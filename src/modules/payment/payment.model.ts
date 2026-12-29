import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type Payment = {
  _id?: ObjectId;
  orderId: ObjectId | string;
  buyerId: ObjectId | string;
  sellerId: ObjectId | string;
  transactionId: string;
  gatewayRef?: string;
  amount: number;
  currency: 'BDT';
  method: 'sslcommerz';
  status: PaymentStatus;
  gatewayResponse?: {
    status: string;
    bankTranId?: string;
    cardType?: string;
  };
  createdAt: Date;
  updatedAt: Date;
};

export const paymentsCollection = db.collection<Payment>('payments');
