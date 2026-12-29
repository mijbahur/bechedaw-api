import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import wishlistsController from './wishlists.controller.ts';

export const wishlistsRouter = Router();

wishlistsRouter.use(requireAuth);
wishlistsRouter.get('/', wishlistsController.getMine);
wishlistsRouter.put('/:listingId', wishlistsController.add);
wishlistsRouter.delete('/:listingId', wishlistsController.remove);
