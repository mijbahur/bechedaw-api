import { ObjectId } from 'mongodb';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { WishlistListing } from './wishlists.model.ts';
import repository from './wishlists.repository.ts';

function assertBuyer(user: AuthenticatedUser): void {
  const canBuy =
    user.role === 'user' ||
    (user.role === 'seller' && user.sellerStatus === 'approved');
  if (!canBuy) {
    throw ApiError.forbidden('Buyer access is required.');
  }
}

function validateListingId(listingId: string): void {
  if (!/^[a-f\d]{24}$/i.test(listingId) || !ObjectId.isValid(listingId)) {
    throw ApiError.badRequest('Invalid listing id.');
  }
}

const getMine = async (user: AuthenticatedUser): Promise<WishlistListing[]> => {
  assertBuyer(user);
  return repository.findMine(user.id);
};

const add = async (
  user: AuthenticatedUser,
  listingId: string,
): Promise<void> => {
  assertBuyer(user);
  validateListingId(listingId);
  if (!(await repository.isPublicListing(listingId))) {
    throw ApiError.notFound('Approved listing was not found.');
  }
  await repository.add(user.id, listingId);
};

const remove = async (
  user: AuthenticatedUser,
  listingId: string,
): Promise<void> => {
  assertBuyer(user);
  validateListingId(listingId);
  await repository.remove(user.id, listingId);
};

export default { getMine, add, remove };
