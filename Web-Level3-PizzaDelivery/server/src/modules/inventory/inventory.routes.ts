import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { validateRequest } from '../../common/middleware/validateRequest';
import { requireCsrfToken } from '../auth/csrf.middleware';
import type { InventoryService } from './inventory.service';
import {
  adjustStockSchema,
  inventoryIngredientIdParamSchema,
  stockMovementQuerySchema,
  updateThresholdSchema,
} from './inventory.validators';

export function createAdminInventoryRouter(
  inventoryService: InventoryService,
  limiters: { write: RequestHandler; read: RequestHandler },
): Router {
  const router = Router();

  router.post(
    '/adjustments',
    limiters.write,
    requireCsrfToken,
    validateRequest({ body: adjustStockSchema }),
    async (req, res, next) => {
      try {
        const result = await inventoryService.adjustStock(req.body, req.auth!.user.id);
        res.status(201).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/ingredients/:ingredientId/threshold',
    limiters.write,
    requireCsrfToken,
    validateRequest({
      params: inventoryIngredientIdParamSchema,
      body: updateThresholdSchema,
    }),
    async (req, res, next) => {
      try {
        const { ingredientId } = req.params as unknown as z.infer<
          typeof inventoryIngredientIdParamSchema
        >;
        const ingredient = await inventoryService.updateThreshold(
          ingredientId,
          req.body.lowStockThreshold,
        );
        res.status(200).json({ success: true, ingredient });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/low-stock', limiters.read, async (_req, res, next) => {
    try {
      const alerts = await inventoryService.listLowStockAlerts();
      res.status(200).json({ success: true, alerts });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/movements',
    limiters.read,
    validateRequest({ query: stockMovementQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof stockMovementQuerySchema>;
        const movements = await inventoryService.listStockMovements({
          ingredientId: query.ingredientId,
          orderId: query.orderId,
          limit: query.limit,
        });
        res.status(200).json({ success: true, movements });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
