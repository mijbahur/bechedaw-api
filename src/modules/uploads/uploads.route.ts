import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import controller from './uploads.controller.ts';

export const uploadsRouter = Router();

uploadsRouter.post('/sign', requireAuth, controller.sign);
