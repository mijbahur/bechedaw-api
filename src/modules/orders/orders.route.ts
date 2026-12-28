import express from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import ordersController from './orders.controller.ts';

export const ordersRouter = express.Router();

ordersRouter.post('/', requireAuth, ordersController.createOrder);
ordersRouter.get('/my', requireAuth, ordersController.getMyOrders);
ordersRouter.get('/:id', requireAuth, ordersController.getOrderById);
