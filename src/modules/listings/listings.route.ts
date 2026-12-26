import express, { type Request, type Response } from 'express';
import listingsController from './listings.controller.ts';

export const listingsRouter = express.Router();

listingsRouter.get('/', listingsController.getAllListings);
