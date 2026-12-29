import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import type { OrderListingSnapshot } from '../orders/orders.model.ts';

export type Review = {
  _id?: ObjectId;
  orderId: ObjectId;
  reviewerId: ObjectId | string;
  sellerId: ObjectId | string;
  listingId: ObjectId | string;
  rating: number;
  comment: string;
  createdAt: Date;
};

export type CreateReviewInput = {
  orderId: string;
  rating: number;
  comment: string;
};

export type MyReview = {
  id: string;
  orderId: string;
  orderNumber: string;
  listingSnapshot: OrderListingSnapshot;
  rating: number;
  comment: string;
  createdAt: Date;
};

export const reviewsCollection = db.collection<Review>('reviews');
