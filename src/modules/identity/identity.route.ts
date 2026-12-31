import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import controller from './identity.controller.ts';

export const identityRouter = Router();

identityRouter.use(requireAuth);
identityRouter.get('/', controller.getMine);
identityRouter.patch('/', controller.updateMine);
