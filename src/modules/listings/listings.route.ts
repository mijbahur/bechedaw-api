import express, { type Request, type Response } from 'express';
import { requireApprovedSeller, requireAuth } from '../../middleware/require-auth.ts';
import listingsController from './listings.controller.ts';

export const listingsRouter = express.Router();
export const sellerListingsRouter = express.Router();

listingsRouter.get('/', listingsController.getAllListings);
listingsRouter.get('/featured', listingsController.getFeaturedListings);
listingsRouter.get('/:id', listingsController.getListingById);
listingsRouter.post(
  '/',
  requireAuth,
  requireApprovedSeller,
  listingsController.createListing,
);

sellerListingsRouter.get(
  '/',
  requireAuth,
  requireApprovedSeller,
  listingsController.getSellerListings,
);
sellerListingsRouter.get(
  '/:id',
  requireAuth,
  requireApprovedSeller,
  listingsController.getSellerListingById,
);
sellerListingsRouter.patch(
  '/:id',
  requireAuth,
  requireApprovedSeller,
  listingsController.updateSellerListing,
);
sellerListingsRouter.delete(
  '/:id',
  requireAuth,
  requireApprovedSeller,
  listingsController.deleteSellerListing,
);
