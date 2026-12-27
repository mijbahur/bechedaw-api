import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import type { Order, OrderFilter, OrderStatus } from './orders.model.ts';
import { orderCollection } from './orders.model.ts';

type UserRecord = {
  _id: ObjectId | string;
  name: string;
  businessName?: string | null;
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

const findUserById = (id: ObjectId | string) =>
  db.collection<UserRecord>('users').findOne({
    _id: { $in: referenceValues(id) },
  });

export default { findForBuyer, findById, findUserById };
