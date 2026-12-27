import { ObjectId } from 'mongodb';
import { verifyListingImages } from '../../config/cloudinary.ts';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import categoriesRepository from '../categories/categories.repository.ts';
import type {
  CreateListingInput,
  Listing,
  ListingSearchFilters,
  PublicListingDetails,
} from './listings.model.ts';
import repository from './listings.repository.ts';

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

const createListing = async (
  user: AuthenticatedUser,
  input: CreateListingInput,
) => {
  if (user.role !== 'seller' || user.sellerStatus !== 'approved') {
    throw ApiError.forbidden('Approved seller access is required.');
  }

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

export default { createListing, getListingById, getListings };