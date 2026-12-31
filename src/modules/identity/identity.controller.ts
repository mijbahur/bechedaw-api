import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import service from './identity.service.ts';

const getMine = asyncHandler(async (req: Request, res: Response) => {
  const profile = await service.getMyProfile(getAuthenticatedUser(req));
  res.json({ data: profile });
});

const updateMine = asyncHandler(async (req: Request, res: Response) => {
  const profile = await service.updateMyProfile(
    getAuthenticatedUser(req),
    req.body,
  );
  res.json({ data: profile });
});

export default { getMine, updateMine };
