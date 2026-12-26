import { Router, type RequestHandler } from 'express';
import { createApiRateLimiters } from '../../common/middleware/apiRateLimit.middleware';
import {
  requireActiveAccount,
  requirePermission,
  requireRole,
} from '../../modules/auth/auth.middleware';
import type { CatalogRepository } from '../../modules/catalog/catalog.repository';
import {
  createAdminCatalogRouter,
  createPublicCatalogRouter,
} from '../../modules/catalog/catalog.routes';
import { CatalogService } from '../../modules/catalog/catalog.service';
import type { InventoryRepository } from '../../modules/inventory/inventory.repository';
import { createAdminInventoryRouter } from '../../modules/inventory/inventory.routes';
import { InventoryService } from '../../modules/inventory/inventory.service';
import type { LoyaltyRepository } from '../../modules/loyalty/loyalty.repository';
import {
  createAdminLoyaltyRouter,
  createCustomerLoyaltyRouter,
} from '../../modules/loyalty/loyalty.routes';
import { LoyaltyService } from '../../modules/loyalty/loyalty.service';
import type { OrderRepository } from '../../modules/orders/order.repository';
import {
  createAdminOrderRouter,
  createCustomerOrderRouter,
  createRazorpayWebhookRouter,
  type RazorpayRouterConfig,
} from '../../modules/orders/order.routes';
import { OrderService } from '../../modules/orders/order.service';
import type { ReviewRepository } from '../../modules/reviews/review.repository';
import {
  createAdminReviewRouter,
  createCustomerReviewRouter,
  createPublicReviewRouter,
} from '../../modules/reviews/review.routes';
import { ReviewService } from '../../modules/reviews/review.service';
import type {
  RazorpayOrderCreator,
  RazorpayPaymentVerifier,
} from '../../modules/orders/order.types';

export interface V1BusinessDeps {
  catalogRepo: CatalogRepository;
  inventoryRepo: InventoryRepository;
  orderRepo: OrderRepository;
  loyaltyRepo?: LoyaltyRepository;
  reviewRepo?: ReviewRepository;
  paymentVerifier?: RazorpayPaymentVerifier;
  razorpayOrderCreator?: RazorpayOrderCreator;
  razorpayConfig?: RazorpayRouterConfig;
  disableRateLimit?: boolean;
}

export interface CreateV1RouterOptions {
  authenticate?: RequestHandler;
  businessDeps?: V1BusinessDeps;
}

export function createV1Router(options?: CreateV1RouterOptions): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'slicecraft-api',
      version: 'v1',
      status: 'foundation',
    });
  });

  if (options?.businessDeps) {
    const {
      catalogRepo,
      inventoryRepo,
      orderRepo,
      loyaltyRepo,
      reviewRepo,
      paymentVerifier,
      razorpayOrderCreator,
      razorpayConfig,
      disableRateLimit,
    } = options.businessDeps;
    const limiters = createApiRateLimiters(Boolean(disableRateLimit));
    const catalogService = new CatalogService(catalogRepo);
    const inventoryService = new InventoryService(inventoryRepo);
    const orderService = new OrderService(
      orderRepo,
      catalogRepo,
      paymentVerifier,
      razorpayOrderCreator,
    );

    router.use('/catalog', createPublicCatalogRouter(catalogService, limiters.catalogRead));
    router.use('/webhooks/razorpay', createRazorpayWebhookRouter(orderService, razorpayConfig?.webhookSecret));

    const reviewService = reviewRepo
      ? new ReviewService(reviewRepo, orderRepo, catalogRepo)
      : undefined;
    if (reviewService) {
      router.use(
        '/reviews',
        createPublicReviewRouter(reviewService, { read: limiters.catalogRead }),
      );
    }

    if (options.authenticate) {
      const auth = options.authenticate;

      router.use(
        '/orders',
        auth,
        requireActiveAccount,
        createCustomerOrderRouter(
          orderService,
          {
            quote: limiters.orderQuote,
            create: limiters.orderCreate,
            read: limiters.authenticatedRead,
          },
          razorpayConfig,
        ),
      );

      router.use(
        '/admin/catalog',
        auth,
        requireActiveAccount,
        requireRole('admin'),
        requirePermission('admin:catalog'),
        createAdminCatalogRouter(catalogService, {
          write: limiters.adminWrite,
          read: limiters.authenticatedRead,
        }),
      );

      router.use(
        '/admin/inventory',
        auth,
        requireActiveAccount,
        requireRole('admin'),
        requirePermission('admin:inventory'),
        createAdminInventoryRouter(inventoryService, {
          write: limiters.adminWrite,
          read: limiters.authenticatedRead,
        }),
      );

      router.use(
        '/admin/orders',
        auth,
        requireActiveAccount,
        requireRole('admin'),
        requirePermission('admin:orders'),
        createAdminOrderRouter(orderService, {
          write: limiters.adminWrite,
          read: limiters.authenticatedRead,
        }),
      );

      if (loyaltyRepo) {
        const loyaltyService = new LoyaltyService(loyaltyRepo);

        router.use(
          '/loyalty',
          auth,
          requireActiveAccount,
          createCustomerLoyaltyRouter(loyaltyService, {
            read: limiters.authenticatedRead,
          }),
        );

        router.use(
          '/admin/loyalty',
          auth,
          requireActiveAccount,
          requireRole('admin'),
          requirePermission('admin:settings'),
          createAdminLoyaltyRouter(loyaltyService, {
            write: limiters.adminWrite,
            read: limiters.authenticatedRead,
          }),
        );
      }

      if (reviewService) {
        router.use(
          '/reviews',
          auth,
          requireActiveAccount,
          createCustomerReviewRouter(reviewService, {
            read: limiters.authenticatedRead,
            write: limiters.orderCreate,
          }),
        );

        router.use(
          '/admin/reviews',
          auth,
          requireActiveAccount,
          requireRole('admin'),
          requirePermission('admin:orders'),
          createAdminReviewRouter(reviewService, {
            read: limiters.authenticatedRead,
            write: limiters.adminWrite,
          }),
        );
      }
    }
  }

  return router;
}
