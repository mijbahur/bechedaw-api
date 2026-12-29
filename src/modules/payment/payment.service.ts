import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { env } from '../../config/env.ts';
import {
  createSslCommerzClient,
  isSslCommerzConfigured,
} from '../../config/sslcommerz.ts';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { Payment } from './payment.model.ts';
import repository from './payment.repository.ts';

type GatewayValidation = {
  status: string;
  valId: string;
  transactionId: string;
  amount: number;
  currency: string;
  bankTranId?: string;
  cardType?: string;
};

type PaymentCallbackResult = {
  orderId: string | null;
  status: 'paid' | 'unverified' | 'rejected' | 'missing';
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function canBuy(user: AuthenticatedUser): boolean {
  return (
    user.role === 'user' ||
    (user.role === 'seller' && user.sellerStatus === 'approved')
  );
}

function createTransactionId(): string {
  return `BCH-${Date.now()}-${randomBytes(6).toString('hex').toUpperCase()}`;
}

function requireGatewayConfiguration(): void {
  if (
    !isSslCommerzConfigured() ||
    !env.PUBLIC_API_URL ||
    !env.WEB_URL
  ) {
    throw new ApiError(
      503,
      'INTERNAL',
      'The payment gateway is not configured.',
    );
  }
}

function callbackUrl(path: string): string {
  return new URL(`/api/payments/${path}`, `${env.PUBLIC_API_URL}/`).toString();
}

function resultUrl(path: 'success' | 'failed', orderId?: string | null): string {
  const url = new URL(`/checkout/${path}`, `${env.WEB_URL}/`);
  if (orderId) {
    url.searchParams.set('orderId', orderId);
  }
  return url.toString();
}

function readValidation(value: unknown): GatewayValidation | null {
  if (
    !isRecord(value) ||
    typeof value.status !== 'string' ||
    typeof value.val_id !== 'string' ||
    typeof value.tran_id !== 'string' ||
    (typeof value.amount !== 'string' && typeof value.amount !== 'number') ||
    typeof value.currency !== 'string'
  ) {
    return null;
  }
  const amount = Number(value.amount);
  if (!Number.isFinite(amount)) {
    return null;
  }
  return {
    status: value.status.toUpperCase(),
    valId: value.val_id,
    transactionId: value.tran_id,
    amount,
    currency: value.currency.toUpperCase(),
    ...(typeof value.bank_tran_id === 'string'
      ? { bankTranId: value.bank_tran_id }
      : {}),
    ...(typeof value.card_type === 'string'
      ? { cardType: value.card_type }
      : {}),
  };
}

function readGatewayUrl(value: unknown): string | null {
  if (!isRecord(value) || typeof value.GatewayPageURL !== 'string') {
    return null;
  }
  try {
    const url = new URL(value.GatewayPageURL);
    const gatewayHost = env.SSLCOMMERZ_STORE_IS_LIVE
      ? 'securepay.sslcommerz.com'
      : 'sandbox.sslcommerz.com';
    return url.protocol === 'https:' && url.hostname === gatewayHost
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

const startPayment = async (
  user: AuthenticatedUser,
  orderId: string,
): Promise<{ url: string }> => {
  if (!canBuy(user)) {
    throw ApiError.forbidden('A buyer account is required to pay for an order.');
  }
  if (!ObjectId.isValid(orderId)) {
    throw ApiError.notFound('Order not found.');
  }
  requireGatewayConfiguration();

  const context = await repository.findCheckoutContext(orderId);
  if (!context || context.order.buyerId.toString() !== user.id) {
    throw ApiError.notFound('Order not found.');
  }
  const { order, listing, buyer } = context;
  if (
    order.status !== 'pending' ||
    (order.paymentStatus !== 'unpaid' && order.paymentStatus !== 'failed')
  ) {
    throw ApiError.conflict('This order is not awaiting payment.');
  }
  if (
    !listing ||
    listing.sellerId.toString() !== order.sellerId.toString() ||
    listing.price !== order.amount
  ) {
    throw ApiError.conflict('This listing is no longer available at this price.');
  }
  if (!Number.isSafeInteger(order.amount) || order.amount <= 0) {
    throw new ApiError(500, 'INTERNAL', 'The order amount is invalid.');
  }
  if (!buyer?.email) {
    throw ApiError.conflict('Add an email address to your account before paying.');
  }
  if (!order._id) {
    throw new ApiError(500, 'INTERNAL', 'Order details are incomplete.');
  }

  const now = new Date();
  const payment: Payment = {
    orderId: order._id,
    buyerId: order.buyerId,
    sellerId: order.sellerId,
    transactionId: createTransactionId(),
    amount: order.amount,
    currency: 'BDT',
    method: 'sslcommerz',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await repository.create(payment);
  } catch (error) {
    if (isRecord(error) && error.code === 11000) {
      throw ApiError.conflict('A payment attempt is already in progress.');
    }
    throw error;
  }

  const address = order.shippingAddress;
  let gatewayResponse: unknown;
  try {
    const sslCommerz = createSslCommerzClient();
    gatewayResponse = await sslCommerz.init({
      total_amount: payment.amount,
      currency: payment.currency,
      tran_id: payment.transactionId,
      success_url: callbackUrl('success'),
      fail_url: callbackUrl('failure'),
      cancel_url: callbackUrl('cancel'),
      ipn_url: callbackUrl('ipn'),
      shipping_method: 'Courier',
      product_name: order.listingSnapshot.title.slice(0, 100),
      product_category: 'Pre-owned goods',
      product_profile: 'general',
      cus_name: address.name.slice(0, 50),
      cus_email: buyer.email,
      cus_add1: address.address.slice(0, 100),
      cus_add2: address.city.slice(0, 100),
      cus_city: address.city.slice(0, 50),
      cus_state: address.city.slice(0, 50),
      cus_postcode: '1000',
      cus_country: 'Bangladesh',
      cus_phone: address.phone.slice(0, 20),
      cus_fax: '',
      ship_name: address.name.slice(0, 50),
      ship_add1: address.address.slice(0, 100),
      ship_add2: '',
      ship_city: address.city.slice(0, 50),
      ship_state: address.city.slice(0, 50),
      ship_postcode: '1000',
      ship_country: 'Bangladesh',
    });
  } catch (error) {
    await repository.markFailed(payment.transactionId);
    throw error;
  }

  const url = readGatewayUrl(gatewayResponse);
  if (!url) {
    await repository.markFailed(payment.transactionId);
    throw new ApiError(
      502,
      'INTERNAL',
      'The payment gateway did not return a valid checkout URL.',
    );
  }
  return { url };
};

const completePayment = async (
  transactionId: string,
  valId: string,
): Promise<PaymentCallbackResult> => {
  requireGatewayConfiguration();
  if (!transactionId || !valId) {
    return { orderId: null, status: 'unverified' };
  }

  const payment = await repository.findByTransactionId(transactionId);
  if (!payment) {
    return { orderId: null, status: 'missing' };
  }
  const id = payment.orderId.toString();
  if (payment.status === 'paid') {
    return { orderId: id, status: 'paid' };
  }
  if (payment.status !== 'pending') {
    return { orderId: id, status: 'rejected' };
  }

  const response = await createSslCommerzClient().validate({ val_id: valId });
  const verified = readValidation(response);
  if (
    !verified ||
    (verified.status !== 'VALID' && verified.status !== 'VALIDATED') ||
    verified.valId !== valId ||
    verified.transactionId !== payment.transactionId ||
    verified.amount !== payment.amount ||
    verified.currency !== payment.currency
  ) {
    return { orderId: id, status: 'unverified' };
  }

  const result = await repository.complete(payment.transactionId, {
    valId: verified.valId,
    status: verified.status,
    ...(verified.bankTranId ? { bankTranId: verified.bankTranId } : {}),
    ...(verified.cardType ? { cardType: verified.cardType } : {}),
  });
  return { orderId: result.orderId, status: result.status };
};

const failPayment = async (transactionId: string) => {
  if (!transactionId) {
    return { orderId: null, status: 'missing' as const };
  }
  return repository.markFailed(transactionId);
};

export default {
  startPayment,
  completePayment,
  failPayment,
  resultUrl,
};