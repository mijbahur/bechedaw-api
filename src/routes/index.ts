import { Router } from 'express';
import { listingsRouter } from '../modules/listings/listings.route.ts';
import { categoriesRouter } from '../modules/categories/categories.route.ts';

const router = Router()

router.use('/categories', categoriesRouter);
router.use('/listings', listingsRouter);


export default router;