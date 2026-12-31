import { Router } from 'express';
import {
  listingsRouter,
  sellerListingsRouter,
} from '../modules/listings/listings.route.ts';
import { categoriesRouter } from '../modules/categories/categories.route.ts';
import { sellerApplicationsRouter } from '../modules/seller-applications/seller-applications.route.ts';
import { uploadsRouter } from '../modules/uploads/uploads.route.ts';
import {
  ordersRouter,
  sellerSalesRouter,
} from '../modules/orders/orders.route.ts';
import { paymentRouter } from '../modules/payment/payment.routes.ts';
import { reviewsRouter } from '../modules/reviews/reviews.route.ts';
import { analyticsRouter } from '../modules/analytics/analytics.route.ts';
import { wishlistsRouter } from '../modules/wishlists/wishlists.route.ts';
import { adminRouter } from '../modules/admin/admin.route.ts';
import { notificationsRouter } from '../modules/notifications/notifications.route.ts';
import { aiRouter } from '../modules/ai/ai.route.ts';
import { identityRouter } from '../modules/identity/identity.route.ts';

const router = Router()

router.use('/categories', categoriesRouter);
router.use('/seller/listings', sellerListingsRouter);
router.use('/listings', listingsRouter);
router.use('/seller-applications', sellerApplicationsRouter);
router.use('/uploads', uploadsRouter);
router.use('/orders', ordersRouter);
router.use('/seller/sales', sellerSalesRouter);
router.use('/payments', paymentRouter);
router.use('/reviews', reviewsRouter);
router.use('/dashboard', analyticsRouter);
router.use('/me/wishlist', wishlistsRouter);
router.use('/me', identityRouter);
router.use('/notifications', notificationsRouter);
router.use('/admin', adminRouter);
router.use('/ai', aiRouter);


export default router;
