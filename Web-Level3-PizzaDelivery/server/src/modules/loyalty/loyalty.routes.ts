import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { validateRequest } from '../../common/middleware/validateRequest';
import { requirePermission } from '../auth/auth.middleware';
import { requireCsrfToken } from '../auth/csrf.middleware';
import type { LoyaltyService } from './loyalty.service';
import {
  createLoyaltyRewardSchema,
  loyaltyTransactionsQuerySchema,
  rewardIdParamSchema,
  updateLoyaltyRewardSchema,
} from './loyalty.validators';

export function createCustomerLoyaltyRouter(
  loyaltyService: LoyaltyService,
  limiters: { read: RequestHandler },
): Router {
  const router = Router();

  router.get(
    '/summary',
    limiters.read,
    requirePermission('profile:manage_own'),
    async (req, res, next) => {
      try {
        const summary = await loyaltyService.getCustomerSummary(req.auth!.user.id);
        res.status(200).json({ success: true, summary });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/transactions',
    limiters.read,
    requirePermission('profile:manage_own'),
    validateRequest({ query: loyaltyTransactionsQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof loyaltyTransactionsQuerySchema>;
        const result = await loyaltyService.listCustomerTransactions(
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

  router.get(
    '/rewards',
    limiters.read,
    requirePermission('profile:manage_own'),
    async (req, res, next) => {
      try {
        const result = await loyaltyService.listCustomerRewards(req.auth!.user.id);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createAdminLoyaltyRouter(
  loyaltyService: LoyaltyService,
  limiters: { write: RequestHandler; read: RequestHandler },
): Router {
  const router = Router();

  router.get('/rewards', limiters.read, async (_req, res, next) => {
    try {
      const rewards = await loyaltyService.listAdminRewards();
      res.status(200).json({ success: true, rewards });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/rewards',
    limiters.write,
    requireCsrfToken,
    validateRequest({ body: createLoyaltyRewardSchema }),
    async (req, res, next) => {
      try {
        const reward = await loyaltyService.createAdminReward(req.body);
        res.status(201).json({ success: true, reward });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/rewards/:rewardId',
    limiters.write,
    requireCsrfToken,
    validateRequest({ params: rewardIdParamSchema, body: updateLoyaltyRewardSchema }),
    async (req, res, next) => {
      try {
        const { rewardId } = req.params as unknown as z.infer<typeof rewardIdParamSchema>;
        const reward = await loyaltyService.updateAdminReward(rewardId, req.body);
        res.status(200).json({ success: true, reward });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
