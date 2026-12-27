import { Router } from 'express';
import {
  listingsRouter,
  sellerListingsRouter,
} from '../modules/listings/listings.route.ts';
import { categoriesRouter } from '../modules/categories/categories.route.ts';
import { sellerApplicationsRouter } from '../modules/seller-applications/seller-applications.route.ts';
import { uploadsRouter } from '../modules/uploads/uploads.route.ts';
import { ordersRouter } from '../modules/orders/orders.route.ts';

const router = Router()

router.use('/categories', categoriesRouter);
router.use('/seller/listings', sellerListingsRouter);
router.use('/listings', listingsRouter);
router.use('/seller-applications', sellerApplicationsRouter);
router.use('/uploads', uploadsRouter);
router.use('/orders', ordersRouter);


export default router;