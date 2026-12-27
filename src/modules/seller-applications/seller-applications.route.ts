import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import controller from './seller-applications.controller.ts';

export const sellerApplicationsRouter = Router();

sellerApplicationsRouter.use(requireAuth);
sellerApplicationsRouter.get('/me', controller.getMine);
sellerApplicationsRouter.post('/', controller.create);
