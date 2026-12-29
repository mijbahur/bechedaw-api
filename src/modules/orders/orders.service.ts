import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type {
  BuyerOrder,
  CreateOrderInput,
  CreatedOrder,
  Order,
  OrderDetails,
  OrderStatus,
  SellerSale,
  SellerSalesPage,
  SellerSalesFilter,
} from './orders.model.ts';
import repository from './orders.repository.ts';

function canBuy(user: AuthenticatedUser) {
  return (
    user.role === 'user' ||
    (user.role === 'seller' && user.sellerStatus === 'approved')
  );
}

function canSell(user: AuthenticatedUser) {
  return user.role === 'seller' && user.sellerStatus === 'approved';
}

function createOrderNumber(now: Date) {
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = randomBytes(8).toString('hex').toUpperCase();
  return `BCH-${date}-${suffix}`;
}

function readOrderId(order: Order) {
  if (!order._id) {
    throw new ApiError(500, 'INTERNAL', 'Order details are incomplete.');
  }
  return order._id.toHexString();
}

function readReference(id: ObjectId | string) {
  return id.toString();
}

function toBuyerOrder(order: Order): BuyerOrder {
  return {
    id: readOrderId(order),
    orderNumber: order.orderNumber,
    listingSnapshot: order.listingSnapshot,
    amount: order.amount,
    status: order.status,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  };
}

function toSellerSale(order: Order): SellerSale {
  return {
    ...toBuyerOrder(order),
    shippingAddress: order.shippingAddress,
  };
}

const getMyOrders = async (
  user: AuthenticatedUser,
  status?: OrderStatus,
): Promise<BuyerOrder[]> => {
  const orders = await repository.findForBuyer(user.id, status);
  return orders.map(toBuyerOrder);
};

const getSellerSales = async (
  user: AuthenticatedUser,
  filters: SellerSalesFilter,
): Promise<SellerSalesPage> => {
  if (!canSell(user)) {
    throw ApiError.forbidden('Approved seller access is required.');
  }
  const { orders, total } = await repository.findForSeller(user.id, filters);
  return {
    data: orders.map(toSellerSale),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
};

const createOrder = async (
  user: AuthenticatedUser,
  input: CreateOrderInput,
): Promise<CreatedOrder> => {
  if (!canBuy(user)) {
    throw ApiError.forbidden('A buyer account is required to place an order.');
  }
  if (!ObjectId.isValid(input.listingId)) {
    throw ApiError.badRequest('Choose a valid listing.');
  }

  const listing = await repository.findPurchasableListingById(input.listingId);
  if (!listing || !listing._id) {
    throw ApiError.notFound('This listing is no longer available.');
  }
  if (listing.sellerId.toString() === user.id) {
    throw ApiError.forbidden('You cannot buy your own listing.');
  }
  if (!Number.isSafeInteger(listing.price) || listing.price <= 0) {
    throw new ApiError(500, 'INTERNAL', 'The listing price is invalid.');
  }
  if (await repository.findPaidOrderForListing(input.listingId)) {
    throw ApiError.conflict('This listing has already been sold.');
  }

  const now = new Date();
  const order: Order = {
    orderNumber: createOrderNumber(now),
    buyerId: user.id,
    sellerId: listing.sellerId,
    listingId: listing._id,
    listingSnapshot: {
      title: listing.title,
      image: listing.images[0]?.url ?? null,
      price: listing.price,
      condition: listing.condition,
    },
    amount: listing.price,
    status: 'pending',
    paymentStatus: 'unpaid',
    shippingAddress: input.shippingAddress,
    timeline: [{ status: 'pending', at: now, by: user.id }],
    createdAt: now,
    updatedAt: now,
  };
  const id = await repository.create(order);
  return { id, orderNumber: order.orderNumber };
};

const getOrderById = async (
  user: AuthenticatedUser,
  id: string,
): Promise<OrderDetails> => {
  if (!ObjectId.isValid(id)) {
    throw ApiError.notFound('Order not found.');
  }

  const order = await repository.findById(id);
  if (!order) {
    throw ApiError.notFound('Order not found.');
  }

  const canView =
    user.role === 'admin' ||
    readReference(order.buyerId) === user.id ||
    readReference(order.sellerId) === user.id;
  if (!canView) {
    throw ApiError.notFound('Order not found.');
  }

  const seller = await repository.findUserById(order.sellerId);
  const details: OrderDetails = {
    ...toBuyerOrder(order),
    seller: seller
      ? {
          name: seller.name,
          ...(seller.businessName
            ? { businessName: seller.businessName }
            : {}),
        }
      : null,
    shippingAddress: order.shippingAddress,
    timeline: order.timeline.map(({ status, at }) => ({ status, at })),
    ...(order.refundRequest
      ? {
          refundRequest: {
            reason: order.refundRequest.reason,
            status: order.refundRequest.status,
            requestedAt: order.refundRequest.requestedAt,
            ...(order.refundRequest.resolvedAt
              ? { resolvedAt: order.refundRequest.resolvedAt }
              : {}),
          },
        }
      : {}),
  };
  return details;
};

const shipOrder = async (
  user: AuthenticatedUser,
  id: string,
): Promise<{ id: string; status: 'shipped' }> => {
  if (!canSell(user)) {
    throw ApiError.forbidden('Approved seller access is required.');
  }
  if (!ObjectId.isValid(id)) {
    throw ApiError.notFound('Order not found.');
  }
  const order = await repository.findById(id);
  if (!order || readReference(order.sellerId) !== user.id) {
    throw ApiError.notFound('Order not found.');
  }
  if (order.status !== 'confirmed' || order.paymentStatus !== 'paid') {
    throw ApiError.conflict('Only paid, confirmed orders can be shipped.');
  }
  if (!(await repository.markShipped(id, user.id))) {
    throw ApiError.conflict('This order can no longer be marked as shipped.');
  }
  return { id, status: 'shipped' };
};

const deliverOrder = async (
  user: AuthenticatedUser,
  id: string,
): Promise<{ id: string; status: 'delivered' }> => {
  if (!canBuy(user)) {
    throw ApiError.forbidden('A buyer account is required to confirm delivery.');
  }
  if (!ObjectId.isValid(id)) {
    throw ApiError.notFound('Order not found.');
  }
  const order = await repository.findById(id);
  if (!order || readReference(order.buyerId) !== user.id) {
    throw ApiError.notFound('Order not found.');
  }
  if (order.status !== 'shipped' || order.paymentStatus !== 'paid') {
    throw ApiError.conflict('Only paid, shipped orders can be marked delivered.');
  }
  if (!(await repository.markDelivered(id, user.id))) {
    throw ApiError.conflict('This order can no longer be marked as delivered.');
  }
  return { id, status: 'delivered' };
};

export default {
  getMyOrders,
  getSellerSales,
  createOrder,
  getOrderById,
  shipOrder,
  deliverOrder,
};
