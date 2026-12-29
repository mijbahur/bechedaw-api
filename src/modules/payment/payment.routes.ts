import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.ts';
import paymentController from './payment.controller.ts';

export const paymentRouter = Router();

paymentRouter.post('/checkout', requireAuth, paymentController.initPayment);
paymentRouter.get('/success', paymentController.completePayment);
paymentRouter.post('/success', paymentController.completePayment);
paymentRouter.get('/failure', paymentController.failPayment);
paymentRouter.post('/failure', paymentController.failPayment);
paymentRouter.get('/cancel', paymentController.failPayment);
paymentRouter.post('/cancel', paymentController.failPayment);
paymentRouter.post('/ipn', paymentController.receiveIpn);
