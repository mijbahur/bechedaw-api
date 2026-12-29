import { ObjectId } from 'mongodb';
import { notificationsCollection } from './notifications.model.ts';

function userIds(userId: string) {
  return ObjectId.isValid(userId) ? [userId, new ObjectId(userId)] : [userId];
}

async function findForUser(userId: string, unread: boolean | undefined, page: number, limit: number) {
  const query = {
    userId: { $in: userIds(userId) },
    ...(unread ? { isRead: false } : {}),
  };
  const [notifications, total, unreadCount] = await Promise.all([
    notificationsCollection.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    notificationsCollection.countDocuments(query),
    notificationsCollection.countDocuments({ userId: { $in: userIds(userId) }, isRead: false }),
  ]);
  return { notifications, total, unreadCount };
}

async function markRead(userId: string, id: string) {
  if (!ObjectId.isValid(id)) return false;
  const result = await notificationsCollection.updateOne(
    { _id: new ObjectId(id), userId: { $in: userIds(userId) } },
    { $set: { isRead: true } },
  );
  return result.matchedCount > 0;
}

async function markAllRead(userId: string) {
  const result = await notificationsCollection.updateMany(
    { userId: { $in: userIds(userId) }, isRead: false },
    { $set: { isRead: true } },
  );
  return result.modifiedCount;
}

export default { findForUser, markRead, markAllRead };
