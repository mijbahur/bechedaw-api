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

  await db.collection('sellerApplications').createIndex(
    { userId: 1 },
    {
      name: 'one_pending_seller_application_per_user',
      unique: true,
      partialFilterExpression: { status: 'pending' },
    },
  );
}
