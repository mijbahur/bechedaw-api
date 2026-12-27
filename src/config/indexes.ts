import { db } from './db.ts';

export async function ensureIndexes() {
  await db.collection('sellerApplications').createIndex(
    { userId: 1 },
    {
      name: 'one_pending_seller_application_per_user',
      unique: true,
      partialFilterExpression: { status: 'pending' },
    },
  );
}
