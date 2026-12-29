import { Router } from 'express';
import {
  requireAdmin,
  requireAuth,
} from '../../middleware/require-auth.ts';
import adminController from './admin.controller.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);
adminRouter.get('/users', adminController.getUsers);
adminRouter.get('/users/:id', adminController.getUserById);
adminRouter.patch('/users/:id/ban', adminController.banUser);
adminRouter.patch('/users/:id/promote', adminController.promoteUser);
adminRouter.get('/sellers', adminController.getSellers);
adminRouter.patch('/sellers/:id/suspend', adminController.suspendSeller);
adminRouter.get('/sellers/:id/listings', adminController.getSellerListings);
adminRouter.get('/sellers/:id/sales', adminController.getSellerSales);
adminRouter.get('/seller-applications', adminController.getApplications);
adminRouter.get(
  '/seller-applications/:id',
  adminController.getApplicationById,
);
adminRouter.patch(
  '/seller-applications/:id/approve',
  adminController.approveApplication,
);
adminRouter.patch(
  '/seller-applications/:id/reject',
  adminController.rejectApplication,
);
