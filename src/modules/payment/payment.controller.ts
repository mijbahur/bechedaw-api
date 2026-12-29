import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import paymentService from './payment.service.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCallbackValue(req: Request, name: string): string {
  const body = isRecord(req.body) ? req.body[name] : undefined;
  const query = req.query[name];
  const value = typeof body === 'string' ? body : query;
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

const initPayment = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.orderId !== 'string') {
    throw ApiError.badRequest('Choose a valid order to pay for.');
  }
  const result = await paymentService.startPayment(
    getAuthenticatedUser(req),
    req.body.orderId.trim(),
  );
  res.json({ data: result });
});

const completePayment = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.completePayment(
    readCallbackValue(req, 'tran_id'),
    readCallbackValue(req, 'val_id'),
  );
  const destination =
    result.status === 'paid' ? 'success' : 'failed';
  res.redirect(
    303,
    paymentService.resultUrl(destination, result.orderId),
  );
});

const failPayment = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.failPayment(
    readCallbackValue(req, 'tran_id'),
  );
  const destination = result.status === 'paid' ? 'success' : 'failed';
  res.redirect(
    303,
    paymentService.resultUrl(destination, result.orderId),
  );
});

const receiveIpn = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.completePayment(
    readCallbackValue(req, 'tran_id'),
    readCallbackValue(req, 'val_id'),
  );
  if (result.status !== 'paid') {
    throw ApiError.badRequest('The payment notification could not be verified.');
  }
  res.sendStatus(200);
});

export default { initPayment, completePayment, failPayment, receiveIpn };