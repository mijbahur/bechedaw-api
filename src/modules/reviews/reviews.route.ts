import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import reviewsController from './reviews.controller.ts';

export const reviewsRouter = Router();

reviewsRouter.get('/my', requireAuth, reviewsController.getMyReviews);
reviewsRouter.post('/', requireAuth, reviewsController.createReview);
