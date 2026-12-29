import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import analyticsService from './analytics.service.ts';

const getUserDashboard = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await analyticsService.getUserDashboard(
    getAuthenticatedUser(req),
  );
  res.json({ data: dashboard });
});

const getSellerDashboard = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await analyticsService.getSellerDashboard(
    getAuthenticatedUser(req),
  );
  res.json({ data: dashboard });
});

const getAdminDashboard = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await analyticsService.getAdminDashboard(getAuthenticatedUser(req));
  res.json({ data: dashboard });
});

export default { getUserDashboard, getSellerDashboard, getAdminDashboard };
