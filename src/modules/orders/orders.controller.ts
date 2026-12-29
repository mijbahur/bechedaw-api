import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import {
  paymentStatuses,
  orderStatuses,
  type CreateOrderInput,
  type PaymentStatus,
  type OrderShippingAddress,
  type OrderStatus,
} from './orders.model.ts';
import ordersService from './orders.service.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOrderStatus(value: string): value is OrderStatus {
  return orderStatuses.some((status) => status === value);
}

function isPaymentStatus(value: string): value is PaymentStatus {
  return paymentStatuses.some((status) => status === value);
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

function readPaymentStatus(value: unknown): PaymentStatus | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (
    typeof value !== 'string' ||
    !isPaymentStatus(value)
  ) {
    throw ApiError.badRequest('Choose a valid payment status.');
  }
  return value;
}

function readPageInteger(
  value: unknown,
  name: string,
  fallback: number,
  maximum: number,
): number {
  if (value === undefined) {
    return fallback;
  }
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    Number(value) < 1 ||
    Number(value) > maximum
  ) {
    throw ApiError.badRequest(`Choose a valid ${name}.`);
  }
  return Number(value);
}

function readAddressField(
  value: unknown,
  name: keyof OrderShippingAddress,
  maxLength: number,
): string {
  if (typeof value !== 'string') {
    throw ApiError.badRequest(`Enter a valid shipping ${name}.`);
  }
  const field = value.trim();
  if (!field || field.length > maxLength) {
    throw ApiError.badRequest(`Enter a valid shipping ${name}.`);
  }
  return field;
}

function readCreateOrderInput(value: unknown): CreateOrderInput {
  if (!isRecord(value) || typeof value.listingId !== 'string') {
    throw ApiError.badRequest('Choose a valid listing and shipping address.');
  }
  const address = value.shippingAddress;
  if (!isRecord(address)) {
    throw ApiError.badRequest('Enter a valid shipping address.');
  }

  return {
    listingId: value.listingId.trim(),
    shippingAddress: {
      name: readAddressField(address.name, 'name', 100),
      phone: readAddressField(address.phone, 'phone', 30),
      address: readAddressField(address.address, 'address', 300),
      city: readAddressField(address.city, 'city', 100),
    },
  };
}

const getMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const orders = await ordersService.getMyOrders(
    getAuthenticatedUser(req),
    readStatus(req.query.status),
  );
  res.json({ data: orders });
});

const getSellerSales = asyncHandler(async (req: Request, res: Response) => {
  const sales = await ordersService.getSellerSales(
    getAuthenticatedUser(req),
    {
      status: readStatus(req.query.status),
      paymentStatus: readPaymentStatus(req.query.paymentStatus),
      page: readPageInteger(req.query.page, 'page', 1, 100000),
      limit: readPageInteger(req.query.limit, 'limit', 12, 50),
    },
  );
  res.json(sales);
});

const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const order = await ordersService.createOrder(
    getAuthenticatedUser(req),
    readCreateOrderInput(req.body),
  );
  res.status(201).json({ data: order });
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

const shipOrder = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id;
  if (typeof id !== 'string') {
    throw ApiError.notFound('Order not found.');
  }
  const order = await ordersService.shipOrder(getAuthenticatedUser(req), id);
  res.json({ data: order });
});

const deliverOrder = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id;
  if (typeof id !== 'string') {
    throw ApiError.notFound('Order not found.');
  }
  const order = await ordersService.deliverOrder(getAuthenticatedUser(req), id);
  res.json({ data: order });
});

export default {
  getMyOrders,
  getSellerSales,
  createOrder,
  getOrderById,
  shipOrder,
  deliverOrder,
};
