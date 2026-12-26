import { Router, type Request, type RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from '../../common/errors/AppError';
import { validateRequest } from '../../common/middleware/validateRequest';
import { requirePermission, requireVerifiedEmail } from '../auth/auth.middleware';
import { requireCsrfToken } from '../auth/csrf.middleware';
import type { OrderService, RazorpayWebhookPayload } from './order.service';
import {
  adminOrderListQuerySchema,
  createOrderSchema,
  createRazorpayOrderBodySchema,
  customerOrderListQuerySchema,
  orderIdParamSchema,
  quoteCartSchema,
  razorpayWebhookBodySchema,
  transitionOrderStatusSchema,
  verifyRazorpayTestPaymentSchema,
} from './order.validators';
import { verifyRazorpayWebhookSignature } from './razorpay.gateway';

export interface RazorpayRouterConfig {
  keyId?: string;
  keySecret?: string;
  webhookSecret?: string;
}

export function createCustomerOrderRouter(
  orderService: OrderService,
  limiters: { quote: RequestHandler; create: RequestHandler; read: RequestHandler },
  razorpayConfig?: RazorpayRouterConfig,
): Router {
  const router = Router();

  router.post(
    '/quote',
    limiters.quote,
    requireVerifiedEmail,
    requirePermission('orders:create'),
    requireCsrfToken,
    validateRequest({ body: quoteCartSchema }),
    async (req, res, next) => {
      try {
        const quote = await orderService.quoteCart(req.body.items);
        res.status(200).json({ success: true, quote });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    limiters.create,
    requireVerifiedEmail,
    requirePermission('orders:create'),
    requireCsrfToken,
    validateRequest({ body: createOrderSchema }),
    async (req, res, next) => {
      try {
        const order = await orderService.createOrder(req.auth!.user.id, req.body);
        res.status(201).json({ success: true, order });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/',
    limiters.read,
    requirePermission('orders:read_own'),
    validateRequest({ query: customerOrderListQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof customerOrderListQuerySchema>;
        const orders = await orderService.listCustomerOrders(req.auth!.user.id, query.limit);
        res.status(200).json({ success: true, orders });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:orderId',
    limiters.read,
    requirePermission('orders:read_own'),
    validateRequest({ params: orderIdParamSchema }),
    async (req, res, next) => {
      try {
        const { orderId } = req.params as unknown as z.infer<typeof orderIdParamSchema>;
        const order = await orderService.getCustomerOrderById(orderId, req.auth!.user.id);
        res.status(200).json({ success: true, order });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:orderId/razorpay-order',
    limiters.create,
    requireVerifiedEmail,
    requirePermission('orders:create'),
    requireCsrfToken,
    validateRequest({ params: orderIdParamSchema, body: createRazorpayOrderBodySchema }),
    async (req, res, next) => {
      try {
        const { orderId } = req.params as unknown as z.infer<typeof orderIdParamSchema>;
        const { order, razorpayOrder } = await orderService.createRazorpayTestOrder(
          orderId,
          req.auth!.user.id,
        );
        res.status(200).json({
          success: true,
          razorpayOrder: {
            ...razorpayOrder,
            keyId: razorpayConfig?.keyId ?? null,
          },
          order,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:orderId/payment/verify',
    limiters.create,
    requireVerifiedEmail,
    requirePermission('orders:create'),
    requireCsrfToken,
    validateRequest({ params: orderIdParamSchema, body: verifyRazorpayTestPaymentSchema }),
    async (req, res, next) => {
      try {
        if (!razorpayConfig?.keySecret) {
          throw new AppError(
            'Razorpay TEST secret is not configured',
            503,
            'PAYMENT_GATEWAY_UNAVAILABLE',
          );
        }
        const { orderId } = req.params as unknown as z.infer<typeof orderIdParamSchema>;
        const order = await orderService.verifyTestPayment(
          orderId,
          req.auth!.user.id,
          req.body,
          razorpayConfig.keySecret,
        );
        res.status(200).json({ success: true, order });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createRazorpayWebhookRouter(
  orderService: OrderService,
  webhookSecret?: string,
): Router {
  const router = Router();

  router.post(
    '/',
    validateRequest({ body: razorpayWebhookBodySchema }),
    async (req: Request & { rawBody?: Buffer }, res, next) => {
      try {
        if (!webhookSecret) {
          throw new AppError(
            'Razorpay webhook secret is not configured',
            503,
            'WEBHOOK_SECRET_UNAVAILABLE',
          );
        }
        if (!req.rawBody || !Buffer.isBuffer(req.rawBody)) {
          throw new AppError('Raw request body is required for webhook verification', 400, 'WEBHOOK_RAW_BODY_MISSING');
        }

        const signature = req.header('x-razorpay-signature');
        if (!verifyRazorpayWebhookSignature(req.rawBody, signature, webhookSecret)) {
          throw new AppError('Invalid Razorpay webhook signature', 400, 'WEBHOOK_SIGNATURE_INVALID');
        }

        const eventId = req.header('x-razorpay-event-id');
        const result = await orderService.handleRazorpayWebhook(
          req.body as RazorpayWebhookPayload,
          eventId,
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createAdminOrderRouter(
  orderService: OrderService,
  limiters: { write: RequestHandler; read: RequestHandler },
): Router {
  const router = Router();

  router.get(
    '/',
    limiters.read,
    validateRequest({ query: adminOrderListQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof adminOrderListQuerySchema>;
        const orders = await orderService.listAdminOrders({
          status: query.status,
          limit: query.limit,
        });
        res.status(200).json({ success: true, orders });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:orderId',
    limiters.read,
    validateRequest({ params: orderIdParamSchema }),
    async (req, res, next) => {
      try {
        const { orderId } = req.params as unknown as z.infer<typeof orderIdParamSchema>;
        const order = await orderService.getAdminOrderById(orderId);
        res.status(200).json({ success: true, order });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:orderId/status',
    limiters.write,
    requireCsrfToken,
    validateRequest({ params: orderIdParamSchema, body: transitionOrderStatusSchema }),
    async (req, res, next) => {
      try {
        const { orderId } = req.params as unknown as z.infer<typeof orderIdParamSchema>;
        const order = await orderService.transitionOrderStatus(
          orderId,
          req.body.status,
          req.auth!.user.id,
          req.body.note,
        );
        res.status(200).json({ success: true, order });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
