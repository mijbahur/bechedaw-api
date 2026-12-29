import { ObjectId, type Filter } from 'mongodb';
import { client, db } from '../../config/db.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { Listing } from '../listings/listings.model.ts';
import type { Order } from '../orders/orders.model.ts';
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
const notificationsCollection = db.collection('notifications');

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
      await notificationsCollection.insertOne(
        {
          userId: application.userId,
          type: 'seller_approved',
          title: 'Seller application approved',
          message: `Your seller application for ${application.businessName} was approved.`,
          link: '/dashboard/seller',
          isRead: false,
          createdAt: now,
        },
        { session },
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
      await notificationsCollection.insertOne(
        {
          userId: application.userId,
          type: 'seller_rejected',
          title: 'Seller application rejected',
          message: `Your seller application for ${application.businessName} was rejected: ${reason}`,
          link: '/dashboard/user/become-seller',
          isRead: false,
          createdAt: now,
        },
        { session },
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
};
