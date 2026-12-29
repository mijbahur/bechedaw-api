import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import type { CreateReviewInput } from './reviews.model.ts';
import reviewsService from './reviews.service.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCreateReviewInput(value: unknown): CreateReviewInput {
  if (
    !isRecord(value) ||
    typeof value.orderId !== 'string' ||
    typeof value.rating !== 'number' ||
    typeof value.comment !== 'string'
  ) {
    throw ApiError.badRequest('Enter an order, rating, and review comment.');
  }
  return {
    orderId: value.orderId.trim(),
    rating: value.rating,
    comment: value.comment,
  };
}

const getMyReviews = asyncHandler(async (req: Request, res: Response) => {
  const reviews = await reviewsService.getMyReviews(getAuthenticatedUser(req));
  res.json({ data: reviews });
});

const createReview = asyncHandler(async (req: Request, res: Response) => {
  const review = await reviewsService.createReview(
    getAuthenticatedUser(req),
    readCreateReviewInput(req.body),
  );
  res.status(201).json({ data: review });
});

export default { getMyReviews, createReview };
