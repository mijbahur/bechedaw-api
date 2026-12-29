import { db } from './db.ts';

export async function ensureIndexes() {
  const listings = db.collection('listings');
  await listings.createIndex(
    { title: 'text', description: 'text' },
    { weights: { title: 5, description: 1 } },
  );
  await listings.createIndex({ status: 1, categoryId: 1, price: 1 });
  await listings.createIndex({ status: 1, createdAt: -1 });
  await listings.createIndex({ status: 1, views: -1 });

  const orders = db.collection('orders');
  await orders.createIndex(
    { orderNumber: 1 },
    { name: 'unique_order_number', unique: true },
  );
  await orders.createIndex(
    { listingId: 1 },
    {
      name: 'one_paid_order_per_listing',
      unique: true,
      partialFilterExpression: { paymentStatus: 'paid' },
    },
  );

  const payments = db.collection('payments');
  await payments.createIndex(
    { transactionId: 1 },
    { name: 'unique_payment_transaction', unique: true },
  );
  await payments.createIndex(
    { orderId: 1 },
    {
      name: 'one_paid_payment_per_order',
      unique: true,
      partialFilterExpression: { status: 'paid' },
    },
  );
  await payments.createIndex(
    { orderId: 1 },
    {
      name: 'one_pending_payment_per_order',
      unique: true,
      partialFilterExpression: { status: 'pending' },
    },
  );
  await payments.createIndex(
    { gatewayRef: 1 },
    { name: 'unique_payment_gateway_ref', unique: true, sparse: true },
  );

  const reviews = db.collection('reviews');
  await reviews.createIndex(
    { orderId: 1 },
    { name: 'unique_review_per_order', unique: true },
  );
  await reviews.createIndex({ sellerId: 1, createdAt: -1 });

  await db.collection('sellerApplications').createIndex(
    { userId: 1 },
    {
      name: 'one_pending_seller_application_per_user',
      unique: true,
      partialFilterExpression: { status: 'pending' },
    },
  );

  await db.collection('notifications').createIndex({
    userId: 1,
    isRead: 1,
    createdAt: -1,
  });
}
