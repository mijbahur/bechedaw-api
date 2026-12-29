import { Router } from 'express';
import {
  requireApprovedSeller,
  requireAuth,
} from '../../middleware/require-auth.ts';
import analyticsController from './analytics.controller.ts';

export const analyticsRouter = Router();

analyticsRouter.get(
  '/user',
  requireAuth,
  analyticsController.getUserDashboard,
);
analyticsRouter.get(
  '/seller',
  requireAuth,
  requireApprovedSeller,
  analyticsController.getSellerDashboard,
);
