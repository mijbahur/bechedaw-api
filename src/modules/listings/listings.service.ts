import { ObjectId } from 'mongodb';
import { verifyListingImages } from '../../config/cloudinary.ts';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import categoriesRepository from '../categories/categories.repository.ts';
import type {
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
  getListings,
  getSellerListings,
};