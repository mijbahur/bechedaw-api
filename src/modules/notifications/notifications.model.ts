import type { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';

export type NotificationType =
  | 'listing_approved'
  | 'listing_rejected'
  | 'listing_removed'
  | 'seller_approved'
  | 'seller_rejected'
  | 'order_placed'
  | 'payment_success'
  | 'order_shipped'
  | 'order_delivered'
  | 'refund_requested'
  | 'refund_approved'
  | 'refund_rejected';

export type Notification = {
  _id?: ObjectId;
  userId: ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: Date;
};

export type NotificationListItem = Omit<Notification, '_id' | 'userId'> & { id: string };

export const notificationsCollection = db.collection<Notification>('notifications');
