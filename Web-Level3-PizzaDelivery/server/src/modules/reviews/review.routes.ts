import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { validateRequest } from '../../common/middleware/validateRequest';
import { requirePermission, requireVerifiedEmail } from '../auth/auth.middleware';
import { requireCsrfToken } from '../auth/csrf.middleware';
import type { ReviewService } from './review.service';
import {
  adminReviewListQuerySchema,
  createReviewSchema,
  moderateReviewSchema,
  pizzaIdParamSchema,
  publicReviewListQuerySchema,
  reviewIdParamSchema,
  updateReviewSchema,
} from './review.validators';

export function createPublicReviewRouter(
  reviewService: ReviewService,
  limiters: { read: RequestHandler },
): Router {
  const router = Router();

  router.get('/summaries', limiters.read, async (_req, res, next) => {
    try {
      const summaries = await reviewService.getAllPizzaSummaries();
      res.status(200).json({ success: true, summaries });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/pizza/:pizzaId',
    limiters.read,
    validateRequest({ params: pizzaIdParamSchema, query: publicReviewListQuerySchema }),
    async (req, res, next) => {
      try {
        const { pizzaId } = req.params as unknown as z.infer<typeof pizzaIdParamSchema>;
        const query = req.query as unknown as z.infer<typeof publicReviewListQuerySchema>;
        const result = await reviewService.listPublicPizzaReviews(
          pizzaId,
          query.page,
          query.limit,
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createCustomerReviewRouter(
  reviewService: ReviewService,
  limiters: { read: RequestHandler; write: RequestHandler },
): Router {
  const router = Router();

  router.get(
    '/pizza/:pizzaId/eligibility',
    limiters.read,
    requirePermission('orders:read_own'),
    validateRequest({ params: pizzaIdParamSchema }),
    async (req, res, next) => {
      try {
        const { pizzaId } = req.params as unknown as z.infer<typeof pizzaIdParamSchema>;
        const result = await reviewService.getPizzaEligibility(req.auth!.user.id, pizzaId);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/my',
    limiters.read,
    requirePermission('orders:read_own'),
    validateRequest({ query: publicReviewListQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof publicReviewListQuerySchema>;
        const result = await reviewService.listMyReviews(
          req.auth!.user.id,
          query.page,
          query.limit,
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    limiters.write,
    requireVerifiedEmail,
    requirePermission('orders:read_own'),
    requireCsrfToken,
    validateRequest({ body: createReviewSchema }),
    async (req, res, next) => {
      try {
        const review = await reviewService.createReview(
          req.auth!.user.id,
          req.auth!.user.fullName,
          req.body,
        );
        res.status(201).json({ success: true, review });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:reviewId',
    limiters.write,
    requireVerifiedEmail,
    requirePermission('orders:read_own'),
    requireCsrfToken,
    validateRequest({ params: reviewIdParamSchema, body: updateReviewSchema }),
    async (req, res, next) => {
      try {
        const { reviewId } = req.params as unknown as z.infer<typeof reviewIdParamSchema>;
        const review = await reviewService.updateOwnReview(
          reviewId,
          req.auth!.user.id,
          req.body,
        );
        res.status(200).json({ success: true, review });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createAdminReviewRouter(
  reviewService: ReviewService,
  limiters: { read: RequestHandler; write: RequestHandler },
): Router {
  const router = Router();

  router.get(
    '/',
    limiters.read,
    validateRequest({ query: adminReviewListQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof adminReviewListQuerySchema>;
        const result = await reviewService.listAdminReviews(
          { status: query.status },
          query.page,
          query.limit,
        );
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:reviewId/moderate',
    limiters.write,
    requireCsrfToken,
    validateRequest({ params: reviewIdParamSchema, body: moderateReviewSchema }),
    async (req, res, next) => {
      try {
        const { reviewId } = req.params as unknown as z.infer<typeof reviewIdParamSchema>;
        const review = await reviewService.moderateReview(
          reviewId,
          req.auth!.user.id,
          req.body,
        );
        res.status(200).json({ success: true, review });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
