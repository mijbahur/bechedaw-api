import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import controller from './notifications.controller.ts';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.get('/', controller.list);
notificationsRouter.patch('/read-all', controller.markAllRead);
notificationsRouter.patch('/:id/read', controller.markRead);
