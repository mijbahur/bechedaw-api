import { Router } from 'express';
import { listingsRouter } from '../modules/listings/listings.route.ts';
import { categoriesRouter } from '../modules/categories/categories.route.ts';
import { sellerApplicationsRouter } from '../modules/seller-applications/seller-applications.route.ts';
import { uploadsRouter } from '../modules/uploads/uploads.route.ts';

const router = Router()

router.use('/categories', categoriesRouter);
router.use('/listings', listingsRouter);
router.use('/seller-applications', sellerApplicationsRouter);
router.use('/uploads', uploadsRouter);


export default router;