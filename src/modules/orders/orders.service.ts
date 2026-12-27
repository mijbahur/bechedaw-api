import { ObjectId } from 'mongodb';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type {
  BuyerOrder,
  Order,
  OrderDetails,
  OrderStatus,
} from './orders.model.ts';
import repository from './orders.repository.ts';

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

const getMyOrders = async (
  user: AuthenticatedUser,
  status?: OrderStatus,
): Promise<BuyerOrder[]> => {
  const orders = await repository.findForBuyer(user.id, status);
  return orders.map(toBuyerOrder);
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

export default { getMyOrders, getOrderById };
