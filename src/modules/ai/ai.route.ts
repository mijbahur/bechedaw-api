import { Router } from 'express';
import { createRateLimiter } from '../../middleware/rate-limit.ts';
import controller from './ai.controller.ts';

export const aiRouter = Router();
aiRouter.post('/chat', createRateLimiter(20, 60_000), controller.chat);
