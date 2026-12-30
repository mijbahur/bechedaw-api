import { ObjectId, type Document, type Filter } from 'mongodb';
import { client, db } from '../../config/db.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { Listing } from '../listings/listings.model.ts';
import type { Order, OrderStatus, PaymentStatus as OrderPaymentStatus } from '../orders/orders.model.ts';
import { paymentsCollection } from '../payment/payment.model.ts';
import { reviewsCollection } from '../reviews/reviews.model.ts';
import { notify } from '../../shared/notify.ts';
import type { SellerApplication } from '../seller-applications/seller-applications.model.ts';
import type {
  AdminApplicationListItem,
  AdminApplicationStatus,
  AdminApplicationsPage,
  AdminSellerListItem,
  AdminSellerListing,
  AdminSellerSale,
  AdminSellersPage,
  AdminUser,
  AdminUserListItem,
  AdminUserOrder,
  AdminUsersFilter,
  AdminUsersPage,
} from './admin.model.ts';

const usersCollection = db.collection<AdminUser>('users');
const listingsCollection = db.collection<Listing>('listings');
const ordersCollection = db.collection<Order>('orders');
const sessionsCollection = db.collection('session');
const applicationsCollection =
  db.collection<SellerApplication>('sellerApplications');

function databaseUserId(userId: string): ObjectId | string {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}

function referenceValues(userId: string): (ObjectId | string)[] {
  return ObjectId.isValid(userId) ? [userId, new ObjectId(userId)] : [userId];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toListItem(user: AdminUser): AdminUserListItem {
  return {
    id: typeof user._id === 'string' ? user._id : user._id.toHexString(),
    name: user.name,
    email: user.email,
    profileImage: user.profileImage ?? null,
    role: user.role,
    sellerStatus: user.sellerStatus ?? null,
    isBanned: user.isBanned === true,
    createdAt: user.createdAt,
  };
}

async function findMany(
  filters: AdminUsersFilter,
): Promise<AdminUsersPage> {
  const query: Filter<AdminUser> = {};
  if (filters.search) {
    const pattern = new RegExp(escapeRegExp(filters.search), 'i');
    query.$or = [{ name: pattern }, { email: pattern }];
  }
  if (filters.role) {
    query.role = filters.role;
  }
  if (filters.banned !== undefined) {
    query.isBanned = filters.banned ? true : { $ne: true };
  }

  const [total, users] = await Promise.all([
    usersCollection.countDocuments(query),
    usersCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .toArray(),
  ]);

  return {
    data: users.map(toListItem),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

async function findById(userId: string): Promise<AdminUser | null> {
  return usersCollection.findOne({ _id: databaseUserId(userId) });
}

async function findOrdersForUser(userId: string): Promise<AdminUserOrder[]> {
  const refs = referenceValues(userId);
  const orders = await ordersCollection
    .find({ $or: [{ buyerId: { $in: refs } }, { sellerId: { $in: refs } }] })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();

  return orders.map((order) => ({
    id: order._id?.toHexString() ?? '',
    orderNumber: order.orderNumber,
    listingTitle: order.listingSnapshot.title,
    amount: order.amount,
    status: order.status,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  }));
}

async function setBanned(userId: string, isBanned: boolean): Promise<boolean> {
  const result = await usersCollection.updateOne(
    { _id: databaseUserId(userId) },
    { $set: { isBanned, updatedAt: new Date() } },
  );
  return result.matchedCount > 0;
}

async function revokeSessions(userId: string): Promise<void> {
  await sessionsCollection.deleteMany({
    userId: { $in: referenceValues(userId) },
  });
}

async function setListingsSuspended(
  sellerId: string,
  suspended: boolean,
): Promise<void> {
  await listingsCollection.updateMany(
    suspended
      ? { sellerId, status: 'approved', deletedAt: null }
      : { sellerId, status: 'suspended', deletedAt: null },
    {
      $set: {
        status: suspended ? 'suspended' : 'approved',
        updatedAt: new Date(),
      },
    },
  );
}

async function promote(userId: string): Promise<boolean> {
  const result = await usersCollection.updateOne(
    { _id: databaseUserId(userId) },
    {
      $set: {
        role: 'seller',
        sellerStatus: 'approved',
        updatedAt: new Date(),
      },
    },
  );
  return result.matchedCount > 0;
}

function userIdKey(value: ObjectId | string): string {
  return typeof value === 'string' ? value : value.toHexString();
}

function toSellerListItem(user: AdminUser): AdminSellerListItem {
  return {
    id: userIdKey(user._id),
    name: user.name,
    email: user.email,
    businessName: user.businessName ?? null,
    phone: user.phone ?? null,
    sellerStatus: user.sellerStatus ?? null,
    isBanned: user.isBanned === true,
    createdAt: user.createdAt,
  };
}

async function findSellers(filters: {
  status?: AdminSellerListItem['sellerStatus'];
  page: number;
  limit: number;
}): Promise<AdminSellersPage> {
  const query: Filter<AdminUser> = { role: 'seller' };
  if (filters.status) {
    query.sellerStatus = filters.status;
  }
  const [total, sellers] = await Promise.all([
    usersCollection.countDocuments(query),
    usersCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .toArray(),
  ]);
  return {
    data: sellers.map(toSellerListItem),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

async function mapApplications(
  applications: SellerApplication[],
): Promise<AdminApplicationListItem[]> {
  if (applications.length === 0) {
    return [];
  }
  const userIds = applications.map((application) => application.userId);
  const users = await usersCollection
    .find({
      _id: {
        $in: userIds.flatMap((userId) => referenceValues(userId)),
      },
    })
    .toArray();
  const usersById = new Map(
    users.map((user) => [userIdKey(user._id), user]),
  );

  return applications.map((application) => {
    const user = usersById.get(application.userId);
    return {
      id: application._id?.toHexString() ?? '',
      userId: application.userId,
      applicantName: user?.name ?? 'Unknown user',
      applicantEmail: user?.email ?? '',
      businessName: application.businessName,
      businessDescription: application.businessDescription,
      status: application.status,
      rejectionReason: application.rejectionReason ?? null,
      createdAt: application.createdAt,
    };
  });
}

async function findApplications(filters: {
  status?: AdminApplicationStatus;
  page: number;
  limit: number;
}): Promise<AdminApplicationsPage> {
  const query: Filter<SellerApplication> = {};
  if (filters.status) {
    query.status = filters.status;
  }
  const [total, applications] = await Promise.all([
    applicationsCollection.countDocuments(query),
    applicationsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .toArray(),
  ]);
  return {
    data: await mapApplications(applications),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

async function findApplicationById(
  applicationId: string,
): Promise<SellerApplication | null> {
  return applicationsCollection.findOne({ _id: new ObjectId(applicationId) });
}

async function approveApplication(
  applicationId: string,
  reviewerId: string,
): Promise<void> {
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const application = await applicationsCollection.findOne(
        { _id: new ObjectId(applicationId) },
        { session },
      );
      if (!application) {
        throw ApiError.notFound('Seller application was not found.');
      }
      if (application.status !== 'pending') {
        throw ApiError.conflict('Only pending applications can be approved.');
      }

      const now = new Date();
      await applicationsCollection.updateOne(
        { _id: application._id, status: 'pending' },
        {
          $set: {
            status: 'approved',
            reviewedBy: reviewerId,
            reviewedAt: now,
          },
        },
        { session },
      );
      await usersCollection.updateOne(
        { _id: { $in: referenceValues(application.userId) } },
        {
          $set: {
            role: 'seller',
            sellerStatus: 'approved',
            businessName: application.businessName,
            businessDescription: application.businessDescription,
            updatedAt: now,
          },
        },
        { session },
      );
      await notify(
        {
          userId: application.userId,
          type: 'seller_approved',
          title: 'Seller application approved',
          message: `Your seller application for ${application.businessName} was approved.`,
          link: '/dashboard/seller',
          isRead: false,
          createdAt: now,
        },
        session,
      );
    });
  } finally {
    await session.endSession();
  }
}

async function rejectApplication(
  applicationId: string,
  reviewerId: string,
  reason: string,
): Promise<void> {
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const application = await applicationsCollection.findOne(
        { _id: new ObjectId(applicationId) },
        { session },
      );
      if (!application) {
        throw ApiError.notFound('Seller application was not found.');
      }
      if (application.status !== 'pending') {
        throw ApiError.conflict('Only pending applications can be rejected.');
      }

      const now = new Date();
      await applicationsCollection.updateOne(
        { _id: application._id, status: 'pending' },
        {
          $set: {
            status: 'rejected',
            rejectionReason: reason,
            reviewedBy: reviewerId,
            reviewedAt: now,
          },
        },
        { session },
      );

      const applicant = await usersCollection.findOne(
        { _id: { $in: referenceValues(application.userId) } },
        { session },
      );
      if (applicant && applicant.role === 'seller') {
        await usersCollection.updateOne(
          { _id: applicant._id },
          { $set: { sellerStatus: 'rejected', updatedAt: now } },
          { session },
        );
      }
      await notify(
        {
          userId: application.userId,
          type: 'seller_rejected',
          title: 'Seller application rejected',
          message: `Your seller application for ${application.businessName} was rejected: ${reason}`,
          link: '/dashboard/user/become-seller',
          isRead: false,
          createdAt: now,
        },
        session,
      );
    });
  } finally {
    await session.endSession();
  }
}

async function setSellerSuspended(
  sellerId: string,
  suspended: boolean,
): Promise<void> {
  await usersCollection.updateOne(
    { _id: { $in: referenceValues(sellerId) } },
    {
      $set: {
        sellerStatus: suspended ? 'suspended' : 'approved',
        updatedAt: new Date(),
      },
    },
  );
  await setListingsSuspended(sellerId, suspended);
}

async function findSellerListings(
  sellerId: string,
): Promise<AdminSellerListing[]> {
  const listings = await listingsCollection
    .find({ sellerId, deletedAt: null })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
  return listings.map((listing) => ({
    id: listing._id?.toHexString() ?? '',
    title: listing.title,
    image: listing.images[0]?.url ?? null,
    price: listing.price,
    status: listing.status,
    views: listing.views ?? 0,
    createdAt: listing.createdAt,
  }));
}

async function findSellerSales(sellerId: string): Promise<AdminSellerSale[]> {
  const orders = await ordersCollection
    .find({ sellerId: { $in: referenceValues(sellerId) } })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
  return orders.map((order) => ({
    id: order._id?.toHexString() ?? '',
    orderNumber: order.orderNumber,
    listingTitle: order.listingSnapshot.title,
    amount: order.amount,
    status: order.status,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  }));
}

async function findAdminOrders(filters: { q?: string; status?: OrderStatus; paymentStatus?: OrderPaymentStatus; from?: Date; to?: Date; page: number; limit: number }) {
  const query: Filter<Order> = {};
  if (filters.status) query.status = filters.status;
  if (filters.paymentStatus) query.paymentStatus = filters.paymentStatus;
  if (filters.from || filters.to) query.createdAt = { ...(filters.from ? { $gte: filters.from } : {}), ...(filters.to ? { $lte: filters.to } : {}) };
  if (filters.q) {
    const search = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchingUsers = await usersCollection.find({ $or: [{ name: { $regex: search, $options: 'i' } }, { email: { $regex: search, $options: 'i' } }] }, { projection: { _id: 1 } }).toArray();
    const ids = matchingUsers.flatMap(({ _id }) => ObjectId.isValid(String(_id)) ? [_id, new ObjectId(String(_id))] : [_id]);
    query.$or = [
      { orderNumber: { $regex: search, $options: 'i' } },
      ...(ObjectId.isValid(filters.q) ? [{ _id: new ObjectId(filters.q) }] : []),
      { buyerId: { $in: ids } },
    ];
  }
  const [orders, total] = await Promise.all([
    ordersCollection.find(query).sort({ createdAt: -1 }).skip((filters.page - 1) * filters.limit).limit(filters.limit).toArray(),
    ordersCollection.countDocuments(query),
  ]);
  const buyerIds = [...new Set(orders.map((order) => order.buyerId.toString()))];
  const buyerRecords = await usersCollection.find({ _id: { $in: buyerIds.flatMap((id) => ObjectId.isValid(id) ? [id, new ObjectId(id)] : [id]) } }, { projection: { name: 1 } }).toArray();
  return { orders, total, buyers: new Map(buyerRecords.map((buyer) => [buyer._id.toString(), buyer.name])) };
}

async function findAdminTransactions(filters: { q?: string; status?: string; from?: Date; page: number; limit: number }) {
  const pipeline: Document[] = [];
  const match: Record<string, unknown> = {};
  if (filters.status) match.status = filters.status;
  if (filters.from) match.createdAt = { $gte: filters.from };
  if (Object.keys(match).length) pipeline.push({ $match: match });
  const userLookup = (field: 'buyerId' | 'sellerId', alias: string) => ({
    $lookup: { from: 'users', let: { userId: { $toString: `$${field}` } }, pipeline: [{ $match: { $expr: { $eq: [{ $toString: '$_id' }, '$$userId'] } } }, { $project: { name: 1 } }], as: alias },
  });
  pipeline.push(
    userLookup('buyerId', 'buyer'), userLookup('sellerId', 'seller'),
    { $lookup: { from: 'orders', let: { orderId: { $toString: '$orderId' } }, pipeline: [{ $match: { $expr: { $eq: [{ $toString: '$_id' }, '$$orderId'] } } }, { $project: { orderNumber: 1 } }], as: 'order' } },
    { $unwind: { path: '$buyer', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$order', preserveNullAndEmptyArrays: true } },
  );
  if (filters.q) {
    const q = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    pipeline.push({ $match: { $or: [{ transactionId: { $regex: q, $options: 'i' } }, { 'order.orderNumber': { $regex: q, $options: 'i' } }] } });
  }
  pipeline.push({ $facet: {
    data: [{ $sort: { createdAt: -1 } }, { $skip: (filters.page - 1) * filters.limit }, { $limit: filters.limit }, { $project: { transactionId: 1, orderNumber: { $ifNull: ['$order.orderNumber', '—'] }, buyerName: { $ifNull: ['$buyer.name', 'Unknown buyer'] }, sellerName: { $ifNull: ['$seller.name', 'Unknown seller'] }, amount: 1, method: 1, status: 1, createdAt: 1 } }],
    metadata: [{ $count: 'total' }],
  } });
  const [result] = await paymentsCollection.aggregate<{ data: Record<string, unknown>[]; metadata: { total: number }[] }>(pipeline).toArray();
  return { data: result?.data ?? [], total: result?.metadata[0]?.total ?? 0 };
}

async function findAdminReviews(filters: { q?: string; rating?: number; page: number; limit: number }) {
  const pipeline: Document[] = [];
  if (filters.rating) pipeline.push({ $match: { rating: filters.rating } });
  pipeline.push(
    { $lookup: { from: 'users', let: { userId: { $toString: '$reviewerId' } }, pipeline: [{ $match: { $expr: { $eq: [{ $toString: '$_id' }, '$$userId'] } } }, { $project: { name: 1 } }], as: 'reviewer' } },
    { $lookup: { from: 'users', let: { userId: { $toString: '$sellerId' } }, pipeline: [{ $match: { $expr: { $eq: [{ $toString: '$_id' }, '$$userId'] } } }, { $project: { name: 1 } }], as: 'seller' } },
    { $unwind: { path: '$reviewer', preserveNullAndEmptyArrays: true } },
    { $unwind: { path: '$seller', preserveNullAndEmptyArrays: true } },
  );
  if (filters.q) {
    const q = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    pipeline.push({ $match: { $or: [{ 'reviewer.name': { $regex: q, $options: 'i' } }, { 'seller.name': { $regex: q, $options: 'i' } }] } });
  }
  pipeline.push({ $facet: {
    data: [{ $sort: { createdAt: -1 } }, { $skip: (filters.page - 1) * filters.limit }, { $limit: filters.limit }, { $project: { reviewerName: { $ifNull: ['$reviewer.name', 'Unknown reviewer'] }, sellerName: { $ifNull: ['$seller.name', 'Unknown seller'] }, comment: 1, rating: 1, createdAt: 1, id: { $toString: '$_id' } } }],
    metadata: [{ $count: 'total' }],
  } });
  const [result] = await reviewsCollection.aggregate<{ data: Record<string, unknown>[]; metadata: { total: number }[] }>(pipeline).toArray();
  return { data: result?.data ?? [], total: result?.metadata[0]?.total ?? 0 };
}

async function deleteAdminReview(id: string) {
  if (!ObjectId.isValid(id)) return false;
  const session = client.startSession();
  let deleted = false;
  try {
    await session.withTransaction(async () => {
      const review = await reviewsCollection.findOne({ _id: new ObjectId(id) }, { session });
      if (!review) return;
      await reviewsCollection.deleteOne({ _id: review._id }, { session });
      const [rating] = await reviewsCollection.aggregate<{ average: number; count: number }>([
        { $match: { sellerId: { $in: referenceValues(review.sellerId.toString()) } } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ], { session }).toArray();
      await usersCollection.updateOne({ _id: { $in: referenceValues(review.sellerId.toString()) } }, { $set: { ratingAvg: rating?.average ?? 0, ratingCount: rating?.count ?? 0 } }, { session });
      deleted = true;
    });
  } finally { await session.endSession(); }
  return deleted;
}

export { toListItem, toSellerListItem, mapApplications };
export default {
  findMany,
  findById,
  findOrdersForUser,
  setBanned,
  revokeSessions,
  setListingsSuspended,
  promote,
  findSellers,
  findApplications,
  findApplicationById,
  approveApplication,
  rejectApplication,
  setSellerSuspended,
  findSellerListings,
  findSellerSales,
  findAdminOrders,
  findAdminTransactions,
  findAdminReviews,
  deleteAdminReview,
};
