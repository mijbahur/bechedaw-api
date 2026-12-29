import { ObjectId, type Filter } from 'mongodb';
import { db } from '../../config/db.ts';
import type { ListingCondition } from '../listings/listings.model.ts';

export const orderStatuses = [
  'pending',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;

export type OrderStatus = (typeof orderStatuses)[number];

export const paymentStatuses = [
  'unpaid',
  'paid',
  'failed',
  'refunded',
] as const;

export type PaymentStatus = (typeof paymentStatuses)[number];

export type OrderListingSnapshot = {
  title: string;
  image: string | null;
  price: number;
  condition: ListingCondition;
};

export type OrderShippingAddress = {
  name: string;
  phone: string;
  address: string;
  city: string;
};

export type CreateOrderInput = {
  listingId: string;
  shippingAddress: OrderShippingAddress;
};

export type CreatedOrder = {
  id: string;
  orderNumber: string;
};

export type OrderTimelineEntry = {
  status: OrderStatus;
  at: Date;
  by: ObjectId | string;
};

export type OrderRefundRequest = {
  reason: string;
  status: 'requested' | 'approved' | 'rejected';
  requestedAt: Date;
  resolvedAt?: Date;
  resolvedBy?: ObjectId | string;
};

export type Order = {
  _id?: ObjectId;
  orderNumber: string;
  buyerId: ObjectId | string;
  sellerId: ObjectId | string;
  listingId: ObjectId | string;
  listingSnapshot: OrderListingSnapshot;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingAddress: OrderShippingAddress;
  timeline: OrderTimelineEntry[];
  refundRequest?: OrderRefundRequest;
  createdAt: Date;
  updatedAt: Date;
};

export type BuyerOrder = {
  id: string;
  orderNumber: string;
  listingSnapshot: OrderListingSnapshot;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
};

export type OrderDetails = BuyerOrder & {
  seller: {
    name: string;
    businessName?: string;
  } | null;
  shippingAddress: OrderShippingAddress;
  timeline: Pick<OrderTimelineEntry, 'status' | 'at'>[];
  refundRequest?: Pick<
    OrderRefundRequest,
    'reason' | 'status' | 'requestedAt' | 'resolvedAt'
  >;
};

export type SellerSale = Pick<
  BuyerOrder,
  | 'id'
  | 'orderNumber'
  | 'listingSnapshot'
  | 'amount'
  | 'status'
  | 'paymentStatus'
  | 'createdAt'
> & {
  shippingAddress: OrderShippingAddress;
};

export type SellerSalesFilter = {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  page: number;
  limit: number;
};

export type SellerSalesPage = {
  data: SellerSale[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type OrderFilter = Filter<Order>;

export const orderCollection = db.collection<Order>('orders');
