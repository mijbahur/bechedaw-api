import { ObjectId } from 'mongodb';
import { client, db } from '../../config/db.ts';
import type { Order } from '../orders/orders.model.ts';
import { orderCollection } from '../orders/orders.model.ts';
import type { MyReview, Review } from './reviews.model.ts';
import { reviewsCollection } from './reviews.model.ts';

type UserRating = {
  _id: ObjectId | string;
  ratingAvg?: number;
  ratingCount?: number;
};

type ReviewWithOrder = Omit<MyReview, 'id'> & {
  _id: ObjectId;
};

function referenceValues(id: ObjectId | string): (ObjectId | string)[] {
  const value = id.toString();
  return ObjectId.isValid(value) ? [value, new ObjectId(value)] : [value];
}

const findOrderForBuyer = (orderId: string, buyerId: string) =>
  orderCollection.findOne({
    _id: new ObjectId(orderId),
    buyerId: { $in: referenceValues(buyerId) },
  });

const findForReviewer = async (reviewerId: string): Promise<MyReview[]> => {
  const rows = await reviewsCollection
    .aggregate<ReviewWithOrder>([
      { $match: { reviewerId: { $in: referenceValues(reviewerId) } } },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: 'orders',
          localField: 'orderId',
          foreignField: '_id',
          as: 'order',
        },
      },
      { $unwind: '$order' },
      {
        $project: {
          _id: 1,
          orderId: 1,
          orderNumber: '$order.orderNumber',
          listingSnapshot: '$order.listingSnapshot',
          rating: 1,
          comment: 1,
          createdAt: 1,
        },
      },
    ])
    .toArray();

  return rows.map(({ _id, ...review }) => ({
    ...review,
    id: _id.toHexString(),
    orderId: review.orderId.toString(),
  }));
};

const create = async (
  review: Review,
): Promise<{ id: string; createdAt: Date } | null> => {
  const session = client.startSession();
  let created: { id: string; createdAt: Date } | null = null;
  try {
    await session.withTransaction(async () => {
      const order = await orderCollection.findOne(
        {
          _id: review.orderId,
          buyerId: { $in: referenceValues(review.reviewerId) },
          status: 'delivered',
          paymentStatus: 'paid',
        },
        { session },
      );
      if (!order) {
        created = null;
        return;
      }

      const result = await reviewsCollection.insertOne(review, { session });
      const [rating] = await reviewsCollection
        .aggregate<{ ratingAvg: number; ratingCount: number }>(
          [
            {
              $match: {
                sellerId: { $in: referenceValues(order.sellerId) },
              },
            },
            {
              $group: {
                _id: null,
                ratingAvg: { $avg: '$rating' },
                ratingCount: { $sum: 1 },
              },
            },
          ],
          { session },
        )
        .toArray();
      if (!rating) {
        throw new Error('Seller review totals could not be calculated.');
      }

      const ratingUpdate = await db
        .collection<UserRating>('users')
        .updateOne(
          { _id: { $in: referenceValues(order.sellerId) } },
          {
            $set: {
              ratingAvg: rating.ratingAvg,
              ratingCount: rating.ratingCount,
            },
          },
          { session },
        );
      if (ratingUpdate.matchedCount !== 1) {
        throw new Error('The seller rating record was not found.');
      }
      created = { id: result.insertedId.toHexString(), createdAt: review.createdAt };
    });
  } finally {
    await session.endSession();
  }
  return created;
};

export default { findOrderForBuyer, findForReviewer, create };
