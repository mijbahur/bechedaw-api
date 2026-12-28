import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import type { Listing } from '../listings/listings.model.ts';
import { listingCollection } from '../listings/listings.model.ts';
import type { Order, OrderFilter, OrderStatus } from './orders.model.ts';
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

export default {
  findForBuyer,
  findById,
  findPurchasableListingById,
  findPaidOrderForListing,
  create,
  findUserById,
};
