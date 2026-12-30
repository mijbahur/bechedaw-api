import { ObjectId } from 'mongodb';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { createPrivateDocumentUrl } from '../../config/cloudinary.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { OrderStatus, PaymentStatus } from '../orders/orders.model.ts';
import type {
  AdminApplicationDetails,
  AdminApplicationListItem,
  AdminApplicationStatus,
  AdminApplicationsPage,
  AdminSellerListItem,
  AdminSellerListing,
  AdminSellerSale,
  AdminSellersPage,
  AdminUser,
  AdminUserDetails,
  AdminUserListItem,
  AdminUsersFilter,
  AdminUsersPage,
} from './admin.model.ts';
import repository, {
  mapApplications,
  toListItem,
  toSellerListItem,
} from './admin.repository.ts';

function assertAdmin(user: AuthenticatedUser): void {
  if (user.role !== 'admin') {
    throw ApiError.forbidden('Admin access is required.');
  }
}

function validateUserId(userId: string): void {
  if (!/^[a-f\d]{24}$/i.test(userId) || !ObjectId.isValid(userId)) {
    throw ApiError.badRequest('Invalid user id.');
  }
}

async function findUserOrFail(userId: string): Promise<AdminUser> {
  const user = await repository.findById(userId);
  if (!user) {
    throw ApiError.notFound('User was not found.');
  }
  return user;
}

async function list(
  actor: AuthenticatedUser,
  filters: AdminUsersFilter,
): Promise<AdminUsersPage> {
  assertAdmin(actor);
  return repository.findMany(filters);
}

async function getById(
  actor: AuthenticatedUser,
  userId: string,
): Promise<AdminUserDetails> {
  assertAdmin(actor);
  validateUserId(userId);
  const user = await findUserOrFail(userId);
  const orders = await repository.findOrdersForUser(userId);
  return {
    ...toListItem(user),
    phone: user.phone ?? null,
    address: user.address ?? null,
    businessName: user.businessName ?? null,
    businessDescription: user.businessDescription ?? null,
    orders,
  };
}

async function setBanned(
  actor: AuthenticatedUser,
  userId: string,
  isBanned: boolean,
): Promise<AdminUserListItem> {
  assertAdmin(actor);
  validateUserId(userId);
  if (userId === actor.id) {
    throw ApiError.forbidden('You cannot ban your own account.');
  }
  const user = await findUserOrFail(userId);
  if (user.role === 'admin') {
    throw ApiError.forbidden('Admin accounts cannot be banned.');
  }

  await repository.setBanned(userId, isBanned);
  if (isBanned) {
    await repository.revokeSessions(userId);
    await repository.setListingsSuspended(userId, true);
  } else if (user.role === 'seller' && user.sellerStatus === 'approved') {
    await repository.setListingsSuspended(userId, false);
  }
  return toListItem(await findUserOrFail(userId));
}

async function promote(
  actor: AuthenticatedUser,
  userId: string,
): Promise<AdminUserListItem> {
  assertAdmin(actor);
  validateUserId(userId);
  const user = await findUserOrFail(userId);
  if (user.role === 'admin') {
    throw ApiError.forbidden('Admin accounts cannot be promoted.');
  }
  if (user.role !== 'user') {
    throw ApiError.conflict('Only users can be promoted to seller.');
  }

  await repository.promote(userId);
  return toListItem(await findUserOrFail(userId));
}

async function listSellers(
  actor: AuthenticatedUser,
  filters: { status?: AdminSellerListItem['sellerStatus']; page: number; limit: number },
): Promise<AdminSellersPage> {
  assertAdmin(actor);
  return repository.findSellers(filters);
}

async function findSellerOrFail(userId: string): Promise<AdminUser> {
  const user = await repository.findById(userId);
  if (!user || user.role !== 'seller') {
    throw ApiError.notFound('Seller was not found.');
  }
  return user;
}

async function listApplications(
  actor: AuthenticatedUser,
  filters: { status?: AdminApplicationStatus; page: number; limit: number },
): Promise<AdminApplicationsPage> {
  assertAdmin(actor);
  return repository.findApplications(filters);
}

async function getApplicationById(
  actor: AuthenticatedUser,
  applicationId: string,
): Promise<AdminApplicationDetails> {
  assertAdmin(actor);
  validateUserId(applicationId);
  const application = await repository.findApplicationById(applicationId);
  if (!application) {
    throw ApiError.notFound('Seller application was not found.');
  }
  const applicant = await repository.findById(application.userId);
  if (!applicant) {
    throw ApiError.notFound('Applicant was not found.');
  }
  const [summary] = await mapApplications([application]);
  return {
    ...summary,
    applicantRole: applicant.role,
    applicantSellerStatus: applicant.sellerStatus ?? null,
    applicantIsBanned: applicant.isBanned === true,
    document: {
      url: createPrivateDocumentUrl(application.nidOrDocument.publicId),
      publicId: application.nidOrDocument.publicId,
    },
  };
}

async function approveApplication(
  actor: AuthenticatedUser,
  applicationId: string,
): Promise<AdminApplicationListItem> {
  assertAdmin(actor);
  validateUserId(applicationId);
  await repository.approveApplication(applicationId, actor.id);
  const application = await repository.findApplicationById(applicationId);
  if (!application) {
    throw ApiError.notFound('Seller application was not found.');
  }
  const [summary] = await mapApplications([application]);
  return summary;
}

async function rejectApplication(
  actor: AuthenticatedUser,
  applicationId: string,
  reason: string,
): Promise<AdminApplicationListItem> {
  assertAdmin(actor);
  validateUserId(applicationId);
  const trimmedReason = reason.trim();
  if (!trimmedReason || trimmedReason.length > 500) {
    throw ApiError.badRequest('A rejection reason of 1-500 characters is required.');
  }
  await repository.rejectApplication(applicationId, actor.id, trimmedReason);
  const application = await repository.findApplicationById(applicationId);
  if (!application) {
    throw ApiError.notFound('Seller application was not found.');
  }
  const [summary] = await mapApplications([application]);
  return summary;
}

async function setSellerSuspended(
  actor: AuthenticatedUser,
  sellerId: string,
  suspended: boolean,
): Promise<AdminSellerListItem> {
  assertAdmin(actor);
  validateUserId(sellerId);
  const seller = await findSellerOrFail(sellerId);
  if (suspended && seller.sellerStatus !== 'approved') {
    throw ApiError.conflict('Only approved sellers can be suspended.');
  }
  if (!suspended && seller.sellerStatus !== 'suspended') {
    throw ApiError.conflict('Only suspended sellers can be reinstated.');
  }
  await repository.setSellerSuspended(sellerId, suspended);
  return toSellerListItem(await findSellerOrFail(sellerId));
}

async function getSellerListings(
  actor: AuthenticatedUser,
  sellerId: string,
): Promise<AdminSellerListing[]> {
  assertAdmin(actor);
  validateUserId(sellerId);
  await findSellerOrFail(sellerId);
  return repository.findSellerListings(sellerId);
}

async function getSellerSales(
  actor: AuthenticatedUser,
  sellerId: string,
): Promise<AdminSellerSale[]> {
  assertAdmin(actor);
  validateUserId(sellerId);
  await findSellerOrFail(sellerId);
  return repository.findSellerSales(sellerId);
}

async function getAdminOrders(actor: AuthenticatedUser, filters: { q?: string; status?: OrderStatus; paymentStatus?: PaymentStatus; from?: Date; to?: Date; page: number; limit: number }) {
  assertAdmin(actor);
  const result = await repository.findAdminOrders(filters);
  return {
    data: result.orders.map((order) => ({
      id: order._id?.toHexString() ?? '',
      orderNumber: order.orderNumber,
      buyerName: result.buyers.get(order.buyerId.toString()) ?? 'Unknown buyer',
      listingTitle: order.listingSnapshot.title,
      amount: order.amount,
      status: order.status,
      paymentStatus: order.paymentStatus,
      createdAt: order.createdAt,
    })),
    pagination: { page: filters.page, limit: filters.limit, total: result.total, totalPages: Math.ceil(result.total / filters.limit) },
  };
}

async function getAdminTransactions(actor: AuthenticatedUser, filters: { q?: string; status?: string; from?: Date; page: number; limit: number }) {
  assertAdmin(actor);
  const result = await repository.findAdminTransactions(filters);
  return { data: result.data, pagination: { page: filters.page, limit: filters.limit, total: result.total, totalPages: Math.ceil(result.total / filters.limit) } };
}

async function getAdminReviews(actor: AuthenticatedUser, filters: { q?: string; rating?: number; page: number; limit: number }) {
  assertAdmin(actor);
  const result = await repository.findAdminReviews(filters);
  return { data: result.data, pagination: { page: filters.page, limit: filters.limit, total: result.total, totalPages: Math.ceil(result.total / filters.limit) } };
}

async function deleteAdminReview(actor: AuthenticatedUser, id: string) {
  assertAdmin(actor);
  if (!ObjectId.isValid(id)) throw ApiError.notFound('Review not found.');
  if (!(await repository.deleteAdminReview(id))) throw ApiError.notFound('Review not found.');
}

export default {
  list,
  getById,
  setBanned,
  promote,
  listSellers,
  listApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
  setSellerSuspended,
  getSellerListings,
  getSellerSales,
  getAdminOrders,
  getAdminTransactions,
  getAdminReviews,
  deleteAdminReview,
};
