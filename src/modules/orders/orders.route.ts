import express from 'express';
import {
  requireApprovedSeller,
  requireAuth,
} from '../../middleware/require-auth.ts';
import ordersController from './orders.controller.ts';

export const ordersRouter = express.Router();
export const sellerSalesRouter = express.Router();

ordersRouter.post('/', requireAuth, ordersController.createOrder);
ordersRouter.get('/my', requireAuth, ordersController.getMyOrders);
ordersRouter.patch(
  '/:id/ship',
  requireAuth,
  requireApprovedSeller,
  ordersController.shipOrder,
);
ordersRouter.patch('/:id/deliver', requireAuth, ordersController.deliverOrder);
ordersRouter.get('/:id', requireAuth, ordersController.getOrderById);

sellerSalesRouter.get(
  '/',
  requireAuth,
  requireApprovedSeller,
  ordersController.getSellerSales,
);
