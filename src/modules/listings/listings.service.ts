import { ObjectId } from 'mongodb';
import { verifyListingImages } from '../../config/cloudinary.ts';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import categoriesRepository from '../categories/categories.repository.ts';
import type {
  AdminListingsFilter,
  AdminListingsPage,
  CreateListingInput,
  Listing,
  ListingSearchFilters,
  ListingStatus,
  PublicListingDetails,
  SellerListingDetails,
  SellerListingsPage,
} from './listings.model.ts';
import repository from './listings.repository.ts';

const requireApprovedSeller = (user: AuthenticatedUser) => {
  if (user.role !== 'seller' || user.sellerStatus !== 'approved') {
    throw ApiError.forbidden('Approved seller access is required.');
  }
};

const findOwnedListing = async (user: AuthenticatedUser, id: string) => {
  requireApprovedSeller(user);
  if (!ObjectId.isValid(id)) {
    throw ApiError.notFound('Listing not found.');
  }
  const listing = await repository.findOwnedById(user.id, id);
  if (!listing || listing.deletedAt) {
    throw ApiError.notFound('Listing not found.');
  }
  return listing;
};

const requireAdmin = (user: AuthenticatedUser) => {
  if (user.role !== 'admin') {
    throw ApiError.forbidden('Admin access is required.');
  }
};

const requireListingId = (id: string) => {
  if (!ObjectId.isValid(id)) {
    throw ApiError.notFound('Listing not found.');
  }
};

const findAdminListingOrFail = async (id: string) => {
  requireListingId(id);
  const listing = await repository.findAdminById(id);
  if (!listing || listing.deletedAt) {
    throw ApiError.notFound('Listing not found.');
  }
  return listing;
};

const getAdminListings = (
  user: AuthenticatedUser,
  filters: AdminListingsFilter,
): Promise<AdminListingsPage> => {
  requireAdmin(user);
  if (filters.categoryId && !ObjectId.isValid(filters.categoryId)) {
    throw ApiError.badRequest('Choose a valid category.');
  }
  return repository.findForAdmin(filters);
};

const approveAdminListing = async (user: AuthenticatedUser, id: string) => {
  requireAdmin(user);
  const listing = await findAdminListingOrFail(id);
  if (listing.status !== 'pending') {
    throw ApiError.conflict('Only pending listings can be approved.');
  }
  const now = new Date();
  const updated = await repository.approveById(id, now);
  if (!updated) {
    throw ApiError.conflict('Listing changed. Refresh and try again.');
  }
  await repository.notifySeller({
    userId: listing.sellerId,
    type: 'listing_approved',
    title: 'Listing approved',
    message: `Your listing "${listing.title}" was approved.`,
    link: '/dashboard/seller/listings',
    createdAt: now,
  });
  return { id, status: 'approved' as const };
};

const rejectAdminListing = async (
  user: AuthenticatedUser,
  id: string,
  reason: string,
) => {
  requireAdmin(user);
  const trimmedReason = reason.trim();
  if (!trimmedReason || trimmedReason.length > 500) {
    throw ApiError.badRequest('A rejection reason of 1-500 characters is required.');
  }
  const listing = await findAdminListingOrFail(id);
  if (listing.status !== 'pending') {
    throw ApiError.conflict('Only pending listings can be rejected.');
  }
  const now = new Date();
  const updated = await repository.rejectById(id, trimmedReason, now);
  if (!updated) {
    throw ApiError.conflict('Listing changed. Refresh and try again.');
  }
  await repository.notifySeller({
    userId: listing.sellerId,
    type: 'listing_rejected',
    title: 'Listing rejected',
    message: `Your listing "${listing.title}" was rejected: ${trimmedReason}`,
    link: '/dashboard/seller/listings',
    createdAt: now,
  });
  return { id, status: 'rejected' as const };
};

const featureAdminListing = async (
  user: AuthenticatedUser,
  id: string,
  isFeatured: boolean,
) => {
  requireAdmin(user);
  const listing = await findAdminListingOrFail(id);
  if (listing.status !== 'approved') {
    throw ApiError.conflict('Only approved listings can be featured.');
  }
  const updated = await repository.setFeaturedById(id, isFeatured, new Date());
  if (!updated) {
    throw ApiError.conflict('Listing changed. Refresh and try again.');
  }
  return { id, isFeatured };
};

const deleteAdminListing = async (user: AuthenticatedUser, id: string) => {
  requireAdmin(user);
  requireListingId(id);
  const listing = await repository.findAdminById(id);
  if (!listing) {
    throw ApiError.notFound('Listing not found.');
  }
  if (listing.deletedAt) {
    throw ApiError.conflict('Listing is already deleted.');
  }
  if (await repository.hasBlockingListingOrders(id)) {
    throw ApiError.conflict(
      'This listing cannot be deleted while an order is confirmed or shipped.',
    );
  }

  const now = new Date();
  const hasOrders = await repository.hasListingOrders(id);
  const deleted = hasOrders
    ? await repository.softDeleteById(id, now)
    : await repository.hardDeleteById(id);
  if (!deleted) {
    throw ApiError.conflict('Listing changed. Refresh and try again.');
  }
  await repository.notifySeller({
    userId: listing.sellerId,
    type: 'listing_removed',
    title: 'Listing removed',
    message: `Your listing "${listing.title}" was removed by an admin.`,
    link: '/dashboard/seller/listings',
    createdAt: now,
  });
  return { id, deleted: true };
};

const getListingById = async (id: string): Promise<PublicListingDetails> => {
  if (!ObjectId.isValid(id)) {
    throw ApiError.notFound('Listing not found.');
  }
  const listing = await repository.findApprovedById(id);
  if (!listing) {
    throw ApiError.notFound('Listing not found.');
  }
  return listing;
};

const getFeaturedListings = () => repository.findFeatured(8);

const getListings = (filters: ListingSearchFilters) =>
  repository.findMany(filters);

const getSellerListings = (
  user: AuthenticatedUser,
  filters: { status?: ListingStatus; page: number; limit: number },
): Promise<SellerListingsPage> => {
  requireApprovedSeller(user);
  return repository.findForSeller(user.id, filters);
};

const createListing = async (
  user: AuthenticatedUser,
  input: CreateListingInput,
) => {
  requireApprovedSeller(user);

  const category = await categoriesRepository.findActiveById(input.categoryId);
  if (!category) {
    throw ApiError.badRequest('Choose an active category.');
  }

  const images = await verifyListingImages(user.id, input.images);
  const now = new Date();
  const listing: Listing = {
    title: input.title,
    description: input.description,
    images,
    price: input.price,
    categoryId: new ObjectId(input.categoryId),
    condition: input.condition,
    location: input.location,
    sellerId: user.id,
    status: 'pending',
    isFeatured: false,
    views: 0,
    createdAt: now,
    updatedAt: now,
  };

  return repository.create(listing);
};

const getSellerListingById = async (
  user: AuthenticatedUser,
  id: string,
): Promise<SellerListingDetails> => {
  const listing = await findOwnedListing(user, id);
  if (!listing._id) {
    throw new ApiError(500, 'INTERNAL', 'Listing details are incomplete.');
  }
  return {
    id: listing._id.toHexString(),
    title: listing.title,
    description: listing.description,
    images: listing.images,
    price: listing.price,
    categoryId: listing.categoryId.toHexString(),
    condition: listing.condition,
    location: listing.location,
    status: listing.status,
  };
};

const updateSellerListing = async (
  user: AuthenticatedUser,
  id: string,
  input: CreateListingInput,
) => {
  const listing = await findOwnedListing(user, id);
  if (listing.status === 'sold') {
    throw ApiError.conflict('Sold listings cannot be edited.');
  }
  if (listing.status === 'suspended') {
    throw ApiError.conflict('Suspended listings cannot be edited.');
  }

  const category = await categoriesRepository.findActiveById(input.categoryId);
  if (!category) {
    throw ApiError.badRequest('Choose an active category.');
  }

  const images = await verifyListingImages(user.id, input.images);
  const coreDetailsChanged =
    input.title !== listing.title ||
    input.description !== listing.description ||
    input.price !== listing.price ||
    input.categoryId !== listing.categoryId.toHexString() ||
    input.condition !== listing.condition ||
    images.length !== listing.images.length ||
    images.some(
      (image, index) =>
        image.url !== listing.images[index]?.url ||
        image.publicId !== listing.images[index]?.publicId,
    );
  const status =
    listing.status === 'rejected' ||
    (listing.status === 'approved' && coreDetailsChanged)
      ? 'pending'
      : listing.status;
  const updated = await repository.updateOwnedById(
    user.id,
    id,
    listing.status,
    {
      ...input,
      images,
      categoryId: new ObjectId(input.categoryId),
      status,
      updatedAt: new Date(),
    },
  );
  if (!updated) {
    throw ApiError.conflict('Listing changed. Refresh and try again.');
  }

  return { id, status };
};

const deleteSellerListing = async (user: AuthenticatedUser, id: string) => {
  const listing = await findOwnedListing(user, id);
  if (await repository.hasBlockingListingOrders(id)) {
    throw ApiError.conflict(
      'This listing cannot be deleted while an order is confirmed or shipped.',
    );
  }

  const now = new Date();
  const hasOrders = await repository.hasListingOrders(id);
  const deleted = hasOrders
    ? await repository.softDeleteOwnedById(user.id, id, listing.status, now)
    : await repository.hardDeleteOwnedById(user.id, id, listing.status);
  if (!deleted) {
    throw ApiError.conflict('Listing changed. Refresh and try again.');
  }

  return { id, deleted: true };
};

export default {
  createListing,
  getSellerListingById,
  updateSellerListing,
  deleteSellerListing,
  getListingById,
  getFeaturedListings,
  getListings,
  getSellerListings,
  getAdminListings,
  approveAdminListing,
  rejectAdminListing,
  featureAdminListing,
  deleteAdminListing,
};