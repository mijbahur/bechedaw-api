import express, { type Request, type Response } from 'express';
import { requireApprovedSeller, requireAuth } from '../../middleware/require-auth.ts';
import listingsController from './listings.controller.ts';

export const listingsRouter = express.Router();

listingsRouter.get('/', listingsController.getAllListings);
listingsRouter.post(
  '/',
  requireAuth,
  requireApprovedSeller,
  listingsController.createListing,
);
