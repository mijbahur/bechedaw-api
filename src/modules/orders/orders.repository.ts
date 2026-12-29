import { ObjectId } from 'mongodb';
import { client, db } from '../../config/db.ts';
import type { Listing } from '../listings/listings.model.ts';
import { listingCollection } from '../listings/listings.model.ts';
import type {
  Order,
  OrderFilter,
  OrderStatus,
  SellerSalesFilter,
} from './orders.model.ts';
import { orderCollection } from './orders.model.ts';

type UserRecord = {
  _id: ObjectId | string;
  name: string;
  businessName?: string | null;
};

type SellerRecord = {
  _id: ObjectId | string;
  role: string;
  sellerStatus?: string | null;
  isBanned?: boolean;
  banned?: boolean;
};

function referenceValues(id: ObjectId | string) {
  const value = id.toString();
  return ObjectId.isValid(value) ? [value, new ObjectId(value)] : [value];
}

const findForBuyer = async (
  buyerId: string,
  status?: OrderStatus,
): Promise<Order[]> => {
  const query: OrderFilter = {
    buyerId: { $in: referenceValues(buyerId) },
  };
  if (status) {
    query.status = status;
  }
  return orderCollection.find(query).sort({ createdAt: -1 }).toArray();
};

const findForSeller = async (
  sellerId: string,
  filters: SellerSalesFilter,
): Promise<{ orders: Order[]; total: number }> => {
  const query: OrderFilter = {
    sellerId: { $in: referenceValues(sellerId) },
  };
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.paymentStatus) {
    query.paymentStatus = filters.paymentStatus;
  }
  const [orders, total] = await Promise.all([
    orderCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .toArray(),
    orderCollection.countDocuments(query),
  ]);
  return { orders, total };
};

const findById = (id: string) =>
  orderCollection.findOne({ _id: new ObjectId(id) });

const findPurchasableListingById = async (
  id: string,
): Promise<Listing | null> => {
  const listing = await listingCollection.findOne({
    _id: new ObjectId(id),
    status: 'approved',
    deletedAt: null,
  });
  if (!listing) {
    return null;
  }

  const seller = await db.collection<SellerRecord>('users').findOne({
    _id: { $in: referenceValues(listing.sellerId) },
    role: 'seller',
    sellerStatus: 'approved',
    isBanned: { $ne: true },
    banned: { $ne: true },
  });
  return seller ? listing : null;
};

const findPaidOrderForListing = (listingId: string) =>
  orderCollection.findOne({
    listingId: { $in: referenceValues(listingId) },
    paymentStatus: 'paid',
  });

const create = async (order: Order) => {
  const result = await orderCollection.insertOne(order);
  return result.insertedId.toHexString();
};

const findUserById = (id: ObjectId | string) =>
  db.collection<UserRecord>('users').findOne({
    _id: { $in: referenceValues(id) },
  });

const markShipped = async (id: string, sellerId: string): Promise<boolean> => {
  const session = client.startSession();
  let shipped = false;
  try {
    await session.withTransaction(async () => {
      const ownerFilter = { $in: referenceValues(sellerId) };
      const order = await orderCollection.findOne(
        {
          _id: new ObjectId(id),
          sellerId: ownerFilter,
          status: 'confirmed',
          paymentStatus: 'paid',
        },
        { session },
      );
      if (!order) {
        shipped = false;
        return;
      }

      const now = new Date();
      const result = await orderCollection.updateOne(
        {
          _id: order._id,
          sellerId: ownerFilter,
          status: 'confirmed',
          paymentStatus: 'paid',
        },
        {
          $set: { status: 'shipped', updatedAt: now },
          $push: {
            timeline: { status: 'shipped', at: now, by: sellerId },
          },
        },
        { session },
      );
      if (result.modifiedCount !== 1) {
        shipped = false;
        return;
      }

      await db.collection('notifications').insertOne(
        {
          userId: order.buyerId,
          type: 'order_shipped',
          title: 'Your order has shipped',
          message: `Order ${order.orderNumber} has been marked as shipped.`,
          link: `/dashboard/user/orders/${order._id.toHexString()}`,
          isRead: false,
          createdAt: now,
        },
        { session },
      );
      shipped = true;
    });
  } finally {
    await session.endSession();
  }
  return shipped;
};

const markDelivered = async (
  id: string,
  buyerId: string,
): Promise<boolean> => {
  const session = client.startSession();
  let delivered = false;
  try {
    await session.withTransaction(async () => {
      const ownerFilter = { $in: referenceValues(buyerId) };
      const order = await orderCollection.findOne(
        {
          _id: new ObjectId(id),
          buyerId: ownerFilter,
          status: 'shipped',
          paymentStatus: 'paid',
        },
        { session },
      );
      if (!order) {
        delivered = false;
        return;
      }

      const now = new Date();
      const result = await orderCollection.updateOne(
        {
          _id: order._id,
          buyerId: ownerFilter,
          status: 'shipped',
          paymentStatus: 'paid',
        },
        {
          $set: { status: 'delivered', updatedAt: now },
          $push: {
            timeline: { status: 'delivered', at: now, by: buyerId },
          },
        },
        { session },
      );
      if (result.modifiedCount !== 1) {
        delivered = false;
        return;
      }

      await db.collection('notifications').insertOne(
        {
          userId: order.sellerId,
          type: 'order_delivered',
          title: 'Order delivered',
          message: `Order ${order.orderNumber} was marked as delivered by the buyer.`,
          link: '/dashboard/seller/sales',
          isRead: false,
          createdAt: now,
        },
        { session },
      );
      delivered = true;
    });
  } finally {
    await session.endSession();
  }
  return delivered;
};

export default {
  findForBuyer,
  findForSeller,
  findById,
  findPurchasableListingById,
  findPaidOrderForListing,
  create,
  findUserById,
  markShipped,
  markDelivered,
};
