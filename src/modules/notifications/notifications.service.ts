import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { NotificationListItem } from './notifications.model.ts';
import repository from './notifications.repository.ts';

async function list(user: AuthenticatedUser, unread: boolean | undefined, page: number, limit: number) {
  const result = await repository.findForUser(user.id, unread, page, limit);
  return {
    data: result.notifications.map((notification): NotificationListItem => ({
      id: notification._id!.toHexString(),
      type: notification.type,
      title: notification.title,
      message: notification.message,
      ...(notification.link ? { link: notification.link } : {}),
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    })),
    pagination: { page, limit, total: result.total, totalPages: Math.ceil(result.total / limit) },
    unreadCount: result.unreadCount,
  };
}

async function markRead(user: AuthenticatedUser, id: string) {
  if (!(await repository.markRead(user.id, id))) throw ApiError.notFound('Notification not found.');
}

async function markAllRead(user: AuthenticatedUser) {
  return repository.markAllRead(user.id);
}

export default { list, markRead, markAllRead };
