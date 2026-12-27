import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import { orderStatuses, type OrderStatus } from './orders.model.ts';
import ordersService from './orders.service.ts';

function isOrderStatus(value: string): value is OrderStatus {
  return orderStatuses.some((status) => status === value);
}

function readStatus(value: unknown): OrderStatus | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || !isOrderStatus(value)) {
    throw ApiError.badRequest('Choose a valid order status.');
  }
  return value;
}

const getMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const orders = await ordersService.getMyOrders(
    getAuthenticatedUser(req),
    readStatus(req.query.status),
  );
  res.json({ data: orders });
});

const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id;
  if (typeof id !== 'string') {
    throw ApiError.notFound('Order not found.');
  }
  const order = await ordersService.getOrderById(
    getAuthenticatedUser(req),
    id,
  );
  res.json({ data: order });
});

export default { getMyOrders, getOrderById };
