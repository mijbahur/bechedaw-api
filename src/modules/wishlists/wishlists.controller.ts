import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import { ApiError } from '../../shared/api-error.ts';
import wishlistsService from './wishlists.service.ts';

function getListingId(req: Request): string {
  const { listingId } = req.params;
  if (typeof listingId !== 'string') {
    throw ApiError.badRequest('Invalid listing id.');
  }
  return listingId;
}

const getMine = asyncHandler(async (req: Request, res: Response) => {
  const wishlist = await wishlistsService.getMine(getAuthenticatedUser(req));
  res.json({ data: wishlist });
});

const add = asyncHandler(async (req: Request, res: Response) => {
  const listingId = getListingId(req);
  await wishlistsService.add(getAuthenticatedUser(req), listingId);
  res.json({ data: { listingId } });
});

const remove = asyncHandler(async (req: Request, res: Response) => {
  const listingId = getListingId(req);
  await wishlistsService.remove(getAuthenticatedUser(req), listingId);
  res.json({ data: { listingId } });
});

export default { getMine, add, remove };
