import { ObjectId } from 'mongodb';
import { client, db } from '../../config/db.ts';
import type { Listing } from '../listings/listings.model.ts';
import { listingCollection } from '../listings/listings.model.ts';
import type { Order } from '../orders/orders.model.ts';
import { orderCollection } from '../orders/orders.model.ts';
import type { Payment } from './payment.model.ts';
import { paymentsCollection } from './payment.model.ts';
import { notify } from '../../shared/notify.ts';

type BuyerRecord = {
  _id: ObjectId | string;
  email?: string;
};

type PaymentContext = {
  order: Order;
  listing: Listing | null;
  buyer: BuyerRecord | null;
};

type VerifiedGatewayResult = {
  valId: string;
  status: string;
  bankTranId?: string;
  cardType?: string;
};

type CompletionResult = {
  orderId: string | null;
  status: 'paid' | 'rejected' | 'missing';
};

type FailureResult = {
  orderId: string | null;
  status: 'failed' | 'paid' | 'unchanged' | 'missing';
};

function referenceValues(id: ObjectId | string): (ObjectId | string)[] {
  const value = id.toString();
  return ObjectId.isValid(value) ? [value, new ObjectId(value)] : [value];
}

function objectId(id: ObjectId | string): ObjectId | null {
  if (id instanceof ObjectId) {
    return id;
  }
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

function orderId(payment: Payment): string | null {
  const id = objectId(payment.orderId);
  return id?.toHexString() ?? null;
}

async function findCheckoutContext(id: string): Promise<PaymentContext | null> {
  const order = await orderCollection.findOne({ _id: new ObjectId(id) });
  if (!order) {
    return null;
  }

  const listingObjectId = objectId(order.listingId);
  const [listing, buyer] = await Promise.all([
    listingObjectId
      ? listingCollection.findOne({
          _id: listingObjectId,
          status: 'approved',
          deletedAt: null,
        })
      : Promise.resolve(null),
    db.collection<BuyerRecord>('users').findOne({
      _id: { $in: referenceValues(order.buyerId) },
    }),
  ]);
  return { order, listing, buyer };
}

const findByTransactionId = (transactionId: string) =>
  paymentsCollection.findOne({ transactionId });

const create = (payment: Payment) => paymentsCollection.insertOne(payment);

async function markFailed(transactionId: string): Promise<FailureResult> {
  const session = client.startSession();
  let result: FailureResult = { orderId: null, status: 'missing' };
  try {
    await session.withTransaction(async () => {
      const payment = await paymentsCollection.findOne(
        { transactionId },
        { session },
      );
      if (!payment) {
        result = { orderId: null, status: 'missing' };
        return;
      }

      const id = orderId(payment);
      if (payment.status === 'paid') {
        result = { orderId: id, status: 'paid' };
        return;
      }
      if (payment.status !== 'pending') {
        result = { orderId: id, status: 'unchanged' };
        return;
      }

      const now = new Date();
      await paymentsCollection.updateOne(
        { _id: payment._id, status: 'pending' },
        { $set: { status: 'failed', updatedAt: now } },
        { session },
      );
      const orderObjectId = objectId(payment.orderId);
      if (orderObjectId) {
        await orderCollection.updateOne(
          {
            _id: orderObjectId,
            status: 'pending',
            paymentStatus: { $in: ['unpaid', 'failed'] },
          },
          { $set: { paymentStatus: 'failed', updatedAt: now } },
          { session },
        );
      }
      result = { orderId: id, status: 'failed' };
    });
  } finally {
    await session.endSession();
  }
  return result;
}

async function complete(
  transactionId: string,
  verified: VerifiedGatewayResult,
): Promise<CompletionResult> {
  const session = client.startSession();
  let result: CompletionResult = { orderId: null, status: 'missing' };
  try {
    await session.withTransaction(async () => {
      const payment = await paymentsCollection.findOne(
        { transactionId },
        { session },
      );
      if (!payment) {
        result = { orderId: null, status: 'missing' };
        return;
      }
      const id = orderId(payment);
      if (payment.status === 'paid') {
        result = { orderId: id, status: 'paid' };
        return;
      }
      if (payment.status !== 'pending' || !id) {
        result = { orderId: id, status: 'rejected' };
        return;
      }

      const orderObjectId = objectId(payment.orderId);
      if (!orderObjectId) {
        result = { orderId: id, status: 'rejected' };
        return;
      }
      const order = await orderCollection.findOne(
        { _id: orderObjectId },
        { session },
      );
      if (
        !order ||
        order.status !== 'pending' ||
        (order.paymentStatus !== 'unpaid' && order.paymentStatus !== 'failed')
      ) {
        result = { orderId: id, status: 'rejected' };
        return;
      }

      const listingObjectId = objectId(order.listingId);
      const now = new Date();
      const listingUpdate = listingObjectId
        ? await listingCollection.updateOne(
            {
              _id: listingObjectId,
              status: 'approved',
              price: payment.amount,
              deletedAt: null,
            },
            { $set: { status: 'sold', updatedAt: now } },
            { session },
          )
        : null;
      if (!listingUpdate || listingUpdate.modifiedCount !== 1) {
        result = { orderId: id, status: 'rejected' };
        return;
      }

      const orderUpdate = await orderCollection.updateOne(
        {
          _id: orderObjectId,
          status: 'pending',
          paymentStatus: { $in: ['unpaid', 'failed'] },
        },
        {
          $set: { status: 'confirmed', paymentStatus: 'paid', updatedAt: now },
          $push: {
            timeline: {
              status: 'confirmed',
              at: now,
              by: 'system',
            },
          },
        },
        { session },
      );
      if (orderUpdate.modifiedCount !== 1) {
        throw new Error('The order changed while its payment was completing.');
      }

      const paymentUpdate = await paymentsCollection.updateOne(
        { _id: payment._id, status: 'pending' },
        {
          $set: {
            status: 'paid',
            gatewayRef: verified.valId,
            gatewayResponse: {
              status: verified.status,
              ...(verified.bankTranId
                ? { bankTranId: verified.bankTranId }
                : {}),
              ...(verified.cardType ? { cardType: verified.cardType } : {}),
            },
            updatedAt: now,
          },
        },
        { session },
      );
      if (paymentUpdate.modifiedCount !== 1) {
        throw new Error('The payment changed while it was completing.');
      }

      await orderCollection.updateMany(
        {
          listingId: { $in: referenceValues(order.listingId) },
          _id: { $ne: orderObjectId },
          status: 'pending',
          paymentStatus: { $in: ['unpaid', 'failed'] },
        },
        {
          $set: { status: 'cancelled', updatedAt: now },
          $push: {
            timeline: { status: 'cancelled', at: now, by: 'system' },
          },
        },
        { session },
      );

      await Promise.all([
        notify(
          {
            userId: order.buyerId,
            type: 'payment_success',
            title: 'Payment confirmed',
            message: `Your payment for order ${order.orderNumber} was confirmed.`,
            link: `/dashboard/user/orders/${id}`,
            isRead: false,
            createdAt: now,
          },
          session,
        ),
        notify(
          {
            userId: order.sellerId,
            type: 'order_placed',
            title: 'New paid order',
            message: `Order ${order.orderNumber} has been paid.`,
            link: `/dashboard/seller/sales`,
            isRead: false,
            createdAt: now,
          },
          session,
        ),
      ]);
      result = { orderId: id, status: 'paid' };
    });
  } finally {
    await session.endSession();
  }
  return result;
}

export default {
  findCheckoutContext,
  findByTransactionId,
  create,
  markFailed,
  complete,
};
