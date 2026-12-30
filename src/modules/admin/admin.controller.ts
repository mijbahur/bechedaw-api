import type { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import {
  listingStatuses,
  type ListingStatus,
} from '../listings/listings.model.ts';
import listingsService from '../listings/listings.service.ts';
import {
  sellerStatuses,
  userRoles,
  type AdminApplicationStatus,
  type AdminSellerStatus,
  type UserRole,
} from './admin.model.ts';
import adminService from './admin.service.ts';
import categoriesService from '../categories/categories.service.ts';
import { orderStatuses, paymentStatuses } from '../orders/orders.model.ts';

const applicationStatuses: AdminApplicationStatus[] = [
  'pending',
  'approved',
  'rejected',
];
const transactionStatuses = ['pending', 'paid', 'failed', 'refunded'] as const;

const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const { name, description, image, isActive } = req.body ?? {};
  if (
    typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
    typeof description !== 'string' || description.trim().length > 500 ||
    typeof image !== 'string' || typeof isActive !== 'boolean'
  ) {
    throw ApiError.badRequest('Provide a category name, description, image URL, and visibility.');
  }
  const category = await categoriesService.createCategory({
    name: name.trim(),
    description: description.trim(),
    image: image.trim(),
    isActive,
  });
  res.status(201).json({ data: category });
});

const getCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await categoriesService.loadAdminCategories();
  res.json({ data: categories });
});

const getOrders = asyncHandler(async (req: Request, res: Response) => {
  const q = readQueryString(req.query.q, 'q');
  const status = readQueryString(req.query.status, 'status');
  const paymentStatus = readQueryString(req.query.paymentStatus, 'paymentStatus');
  const fromValue = readQueryString(req.query.from, 'from');
  const toValue = readQueryString(req.query.to, 'to');
  if (q && q.length > 100) throw ApiError.badRequest('Search text cannot exceed 100 characters.');
  const parsedStatus = orderStatuses.find((option) => option === status);
  const parsedPaymentStatus = paymentStatuses.find((option) => option === paymentStatus);
  if (status && !parsedStatus) throw ApiError.badRequest('Choose a valid order status.');
  if (paymentStatus && !parsedPaymentStatus) throw ApiError.badRequest('Choose a valid payment status.');
  const from = fromValue ? new Date(fromValue) : undefined;
  const to = toValue ? new Date(toValue) : undefined;
  if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime()))) throw ApiError.badRequest('Choose valid dates.');
  const orders = await adminService.getAdminOrders(getAuthenticatedUser(req), {
    ...(q ? { q } : {}),
    ...(parsedStatus ? { status: parsedStatus } : {}),
    ...(parsedPaymentStatus ? { paymentStatus: parsedPaymentStatus } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 100000),
    limit: readInteger(readQueryString(req.query.limit, 'limit'), 'limit', 10, 50),
  });
  res.json(orders);
});

const getTransactions = asyncHandler(async (req: Request, res: Response) => {
  const q = readQueryString(req.query.q, 'q');
  const status = readQueryString(req.query.status, 'status');
  const date = readQueryString(req.query.date, 'date');
  if (q && q.length > 100) throw ApiError.badRequest('Search text cannot exceed 100 characters.');
  if (status && !transactionStatuses.includes(status as (typeof transactionStatuses)[number])) throw ApiError.badRequest('Choose a valid payment status.');
  const from = date === '7' || date === '30' ? new Date(Date.now() - Number(date) * 86_400_000) : undefined;
  const result = await adminService.getAdminTransactions(getAuthenticatedUser(req), {
    ...(q ? { q } : {}), ...(status ? { status } : {}), ...(from ? { from } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
    limit: readInteger(readQueryString(req.query.limit, 'limit'), 'limit', 10, 1, 50),
  });
  res.json(result);
});

const getReviews = asyncHandler(async (req: Request, res: Response) => {
  const q = readQueryString(req.query.q, 'q');
  const ratingValue = readQueryString(req.query.rating, 'rating');
  const rating = ratingValue ? Number(ratingValue) : undefined;
  if (q && q.length > 100) throw ApiError.badRequest('Search text cannot exceed 100 characters.');
  if (rating !== undefined && (!Number.isInteger(rating) || rating < 1 || rating > 5)) throw ApiError.badRequest('Choose a rating from 1 to 5.');
  const result = await adminService.getAdminReviews(getAuthenticatedUser(req), {
    ...(q ? { q } : {}), ...(rating ? { rating } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
    limit: readInteger(readQueryString(req.query.limit, 'limit'), 'limit', 10, 1, 50),
  });
  res.json(result);
});

const deleteReview = asyncHandler(async (req: Request, res: Response) => {
  await adminService.deleteAdminReview(getAuthenticatedUser(req), readRouteId(req, 'review'));
  res.json({ data: true });
});

const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const { name, description, image, isActive } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || typeof description !== 'string' || description.trim().length > 500 || typeof image !== 'string' || typeof isActive !== 'boolean') {
    throw ApiError.badRequest('Provide a category name, description, image URL, and visibility.');
  }
  const category = await categoriesService.updateCategory(readRouteId(req, 'category'), { name: name.trim(), description: description.trim(), image: image.trim(), isActive });
  res.json({ data: category });
});

const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  await categoriesService.deleteCategory(readRouteId(req, 'category'));
  res.json({ data: true });
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readQueryString(value: unknown, name: string) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw ApiError.badRequest(`${name} must be a single string value.`);
  }
  return value.trim() || undefined;
}

function readInteger(
  value: string | undefined,
  name: string,
  defaultValue: number,
  minimum: number,
  maximum?: number,
) {
  if (value === undefined) {
    return defaultValue;
  }
  if (!/^\d+$/.test(value)) {
    throw ApiError.badRequest(`${name} must be a whole number.`);
  }
  const number = Number(value);
  if (
    !Number.isSafeInteger(number) ||
    number < minimum ||
    (maximum !== undefined && number > maximum)
  ) {
    throw ApiError.badRequest(`${name} is outside the allowed range.`);
  }
  return number;
}

function isUserRole(value: string): value is UserRole {
  return userRoles.some((role) => role === value);
}

function isSellerStatus(value: string): value is AdminSellerStatus {
  return sellerStatuses.some((status) => status === value);
}

function isApplicationStatus(value: string): value is AdminApplicationStatus {
  return applicationStatuses.some((status) => status === value);
}

function isListingStatus(value: string): value is ListingStatus {
  return listingStatuses.some((status) => status === value);
}

function readUserId(req: Request): string {
  const { id } = req.params;
  if (typeof id !== 'string') {
    throw ApiError.badRequest('Invalid user id.');
  }
  return id;
}

function readRouteId(req: Request, name: string): string {
  const { id } = req.params;
  if (typeof id !== 'string') throw ApiError.badRequest(`Invalid ${name} id.`);
  return id;
}

function readListingId(req: Request): string {
  const { id } = req.params;
  if (typeof id !== 'string') {
    throw ApiError.badRequest('Invalid listing id.');
  }
  return id;
}

const getUsers = asyncHandler(async (req: Request, res: Response) => {
  const search = readQueryString(req.query.search, 'search');
  const role = readQueryString(req.query.role, 'role');
  const banned = readQueryString(req.query.banned, 'banned');
  if (search && search.length > 100) {
    throw ApiError.badRequest('Search text cannot exceed 100 characters.');
  }
  if (role && !isUserRole(role)) {
    throw ApiError.badRequest('Choose a valid user role.');
  }
  if (banned && banned !== 'true' && banned !== 'false') {
    throw ApiError.badRequest('banned must be true or false.');
  }

  const users = await adminService.list(getAuthenticatedUser(req), {
    ...(search ? { search } : {}),
    ...(role && isUserRole(role) ? { role } : {}),
    ...(banned ? { banned: banned === 'true' } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
    limit: readInteger(
      readQueryString(req.query.limit, 'limit'),
      'limit',
      12,
      1,
      50,
    ),
  });
  res.json(users);
});

const getUserById = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.getById(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: user });
});

const banUser = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.isBanned !== 'boolean') {
    throw ApiError.badRequest('isBanned must be a boolean.');
  }
  const user = await adminService.setBanned(
    getAuthenticatedUser(req),
    readUserId(req),
    req.body.isBanned,
  );
  res.json({ data: user });
});

const promoteUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.promote(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: user });
});

const getSellers = asyncHandler(async (req: Request, res: Response) => {
  const status = readQueryString(req.query.status, 'status');
  if (status && !isSellerStatus(status)) {
    throw ApiError.badRequest('Choose a valid seller status.');
  }
  const sellers = await adminService.listSellers(getAuthenticatedUser(req), {
    ...(status && isSellerStatus(status) ? { status } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
    limit: readInteger(
      readQueryString(req.query.limit, 'limit'),
      'limit',
      12,
      1,
      50,
    ),
  });
  res.json(sellers);
});

const suspendSeller = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.suspended !== 'boolean') {
    throw ApiError.badRequest('suspended must be a boolean.');
  }
  const seller = await adminService.setSellerSuspended(
    getAuthenticatedUser(req),
    readUserId(req),
    req.body.suspended,
  );
  res.json({ data: seller });
});

const getSellerListings = asyncHandler(async (req: Request, res: Response) => {
  const listings = await adminService.getSellerListings(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: listings });
});

const getSellerSales = asyncHandler(async (req: Request, res: Response) => {
  const sales = await adminService.getSellerSales(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: sales });
});

const getApplications = asyncHandler(async (req: Request, res: Response) => {
  const status = readQueryString(req.query.status, 'status');
  if (status && !isApplicationStatus(status)) {
    throw ApiError.badRequest('Choose a valid application status.');
  }
  const applications = await adminService.listApplications(
    getAuthenticatedUser(req),
    {
      ...(status && isApplicationStatus(status) ? { status } : {}),
      page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
      limit: readInteger(
        readQueryString(req.query.limit, 'limit'),
        'limit',
        12,
        1,
        50,
      ),
    },
  );
  res.json(applications);
});

const getApplicationById = asyncHandler(
  async (req: Request, res: Response) => {
    const application = await adminService.getApplicationById(
      getAuthenticatedUser(req),
      readUserId(req),
    );
    res.json({ data: application });
  },
);

const approveApplication = asyncHandler(
  async (req: Request, res: Response) => {
    const application = await adminService.approveApplication(
      getAuthenticatedUser(req),
      readUserId(req),
    );
    res.json({ data: application });
  },
);

const rejectApplication = asyncHandler(
  async (req: Request, res: Response) => {
    if (!isRecord(req.body) || typeof req.body.reason !== 'string') {
      throw ApiError.badRequest('A rejection reason is required.');
    }
    const application = await adminService.rejectApplication(
      getAuthenticatedUser(req),
      readUserId(req),
      req.body.reason,
    );
    res.json({ data: application });
  },
);

const getListings = asyncHandler(async (req: Request, res: Response) => {
  const q = readQueryString(req.query.q, 'q');
  const status = readQueryString(req.query.status, 'status');
  const category = readQueryString(req.query.category, 'category');
  const seller = readQueryString(req.query.seller, 'seller');
  if (q && q.length > 100) {
    throw ApiError.badRequest('Search text cannot exceed 100 characters.');
  }
  if (status && !isListingStatus(status)) {
    throw ApiError.badRequest('Choose a valid listing status.');
  }
  if (category && !ObjectId.isValid(category)) {
    throw ApiError.badRequest('category must be a valid id.');
  }
  if (seller && !ObjectId.isValid(seller)) {
    throw ApiError.badRequest('seller must be a valid id.');
  }

  const listings = await listingsService.getAdminListings(
    getAuthenticatedUser(req),
    {
      ...(q ? { q } : {}),
      ...(status && isListingStatus(status) ? { status } : {}),
      ...(category ? { categoryId: category } : {}),
      ...(seller ? { sellerId: seller } : {}),
      page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
      limit: readInteger(
        readQueryString(req.query.limit, 'limit'),
        'limit',
        12,
        1,
        50,
      ),
    },
  );
  res.json(listings);
});

const approveListing = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingsService.approveAdminListing(
    getAuthenticatedUser(req),
    readListingId(req),
  );
  res.json({ data: listing });
});

const rejectListing = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.reason !== 'string') {
    throw ApiError.badRequest('A rejection reason is required.');
  }
  const listing = await listingsService.rejectAdminListing(
    getAuthenticatedUser(req),
    readListingId(req),
    req.body.reason,
  );
  res.json({ data: listing });
});

const featureListing = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.isFeatured !== 'boolean') {
    throw ApiError.badRequest('isFeatured must be a boolean.');
  }
  const listing = await listingsService.featureAdminListing(
    getAuthenticatedUser(req),
    readListingId(req),
    req.body.isFeatured,
  );
  res.json({ data: listing });
});

const deleteListing = asyncHandler(async (req: Request, res: Response) => {
  const listing = await listingsService.deleteAdminListing(
    getAuthenticatedUser(req),
    readListingId(req),
  );
  res.json({ data: listing });
});

export default {
  getCategories,
  getOrders,
  getTransactions,
  getReviews,
  deleteReview,
  updateCategory,
  deleteCategory,
  createCategory,
  getUsers,
  getUserById,
  banUser,
  promoteUser,
  getSellers,
  suspendSeller,
  getSellerListings,
  getSellerSales,
  getApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
  getListings,
  approveListing,
  rejectListing,
  featureListing,
  deleteListing,
};
