import { MongoServerError, ObjectId } from 'mongodb';
import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { CreateReviewInput, MyReview, Review } from './reviews.model.ts';
import repository from './reviews.repository.ts';

function canReview(user: AuthenticatedUser): boolean {
  return (
    user.role === 'user' ||
    (user.role === 'seller' && user.sellerStatus === 'approved')
  );
}

const getMyReviews = async (user: AuthenticatedUser): Promise<MyReview[]> => {
  if (!canReview(user)) {
    throw ApiError.forbidden('A buyer account is required to review an order.');
  }
  return repository.findForReviewer(user.id);
};

const createReview = async (
  user: AuthenticatedUser,
  input: CreateReviewInput,
): Promise<{ id: string; createdAt: Date }> => {
  if (!canReview(user)) {
    throw ApiError.forbidden('A buyer account is required to review an order.');
  }
  if (!ObjectId.isValid(input.orderId)) {
    throw ApiError.notFound('Order not found.');
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw ApiError.badRequest('Rating must be a whole number from 1 to 5.');
  }
  const comment = input.comment.trim();
  if (comment.length < 3 || comment.length > 1000) {
    throw ApiError.badRequest('Review must be between 3 and 1000 characters.');
  }

  const order = await repository.findOrderForBuyer(input.orderId, user.id);
  if (!order) {
    throw ApiError.notFound('Order not found.');
  }
  if (order.status !== 'delivered' || order.paymentStatus !== 'paid') {
    throw ApiError.conflict('Only delivered, paid orders can be reviewed.');
  }

  const review: Review = {
    orderId: new ObjectId(input.orderId),
    reviewerId: user.id,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating: input.rating,
    comment,
    createdAt: new Date(),
  };
  try {
    const created = await repository.create(review);
    if (!created) {
      throw ApiError.conflict('This order is no longer eligible for review.');
    }
    return created;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw ApiError.conflict('You have already reviewed this order.');
    }
    throw error;
  }
};

export default { getMyReviews, createReview };
