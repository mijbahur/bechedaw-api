import type { ClientSession } from 'mongodb';
import { notificationsCollection, type Notification } from '../modules/notifications/notifications.model.ts';

export function notify(notification: Notification, session?: ClientSession) {
  return notificationsCollection.insertOne(notification, session ? { session } : {});
}

