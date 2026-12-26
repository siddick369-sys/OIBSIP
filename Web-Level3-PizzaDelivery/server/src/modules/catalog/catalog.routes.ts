import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { validateRequest } from '../../common/middleware/validateRequest';
import { requireCsrfToken } from '../auth/csrf.middleware';
import type { CatalogService } from './catalog.service';
import {
  adminIngredientQuerySchema,
  adminPizzaQuerySchema,
  categoryIdParamSchema,
  createCategorySchema,
  createIngredientSchema,
  createPizzaSchema,
  ingredientIdParamSchema,
  pizzaIdParamSchema,
  publicIngredientQuerySchema,
  publicPizzaQuerySchema,
  updateCategorySchema,
  updateIngredientSchema,
  updatePizzaSchema,
} from './catalog.validators';

export function createPublicCatalogRouter(
  catalogService: CatalogService,
  readLimiter: RequestHandler,
): Router {
  const router = Router();

  router.get('/categories', readLimiter, async (_req, res, next) => {
    try {
      const categories = await catalogService.listCategories(true);
      res.status(200).json({ success: true, categories });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/ingredients',
    readLimiter,
    validateRequest({ query: publicIngredientQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof publicIngredientQuerySchema>;
        const ingredients = await catalogService.listIngredients({
          category: query.category,
          onlyActive: true,
        });
        res.status(200).json({ success: true, ingredients });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/pizzas',
    readLimiter,
    validateRequest({ query: publicPizzaQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof publicPizzaQuerySchema>;
        const pizzas = await catalogService.listPizzas({
          categorySlug: query.categorySlug,
          onlyActive: true,
          onlyFeatured: query.featured === undefined ? undefined : query.featured === 'true',
        });
        res.status(200).json({ success: true, pizzas });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createAdminCatalogRouter(
  catalogService: CatalogService,
  limiters: { write: RequestHandler; read: RequestHandler },
): Router {
  const router = Router();

  router.get('/categories', limiters.read, async (_req, res, next) => {
    try {
      const categories = await catalogService.listCategories(false);
      res.status(200).json({ success: true, categories });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/categories',
    limiters.write,
    requireCsrfToken,
    validateRequest({ body: createCategorySchema }),
    async (req, res, next) => {
      try {
        const category = await catalogService.createCategory(req.body);
        res.status(201).json({ success: true, category });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/categories/:categoryId',
    limiters.write,
    requireCsrfToken,
    validateRequest({ params: categoryIdParamSchema, body: updateCategorySchema }),
    async (req, res, next) => {
      try {
        const { categoryId } = req.params as unknown as z.infer<typeof categoryIdParamSchema>;
        const category = await catalogService.updateCategory(categoryId, req.body);
        res.status(200).json({ success: true, category });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/ingredients',
    limiters.read,
    validateRequest({ query: adminIngredientQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof adminIngredientQuerySchema>;
        const ingredients = await catalogService.listIngredients({
          category: query.category,
          onlyActive: query.onlyActive === undefined ? undefined : query.onlyActive === 'true',
        });
        res.status(200).json({ success: true, ingredients });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/ingredients',
    limiters.write,
    requireCsrfToken,
    validateRequest({ body: createIngredientSchema }),
    async (req, res, next) => {
      try {
        const ingredient = await catalogService.createIngredient(req.body);
        res.status(201).json({ success: true, ingredient });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/ingredients/:ingredientId',
    limiters.write,
    requireCsrfToken,
    validateRequest({ params: ingredientIdParamSchema, body: updateIngredientSchema }),
    async (req, res, next) => {
      try {
        const { ingredientId } = req.params as unknown as z.infer<typeof ingredientIdParamSchema>;
        const ingredient = await catalogService.updateIngredient(ingredientId, req.body);
        res.status(200).json({ success: true, ingredient });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/pizzas',
    limiters.read,
    validateRequest({ query: adminPizzaQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.query as unknown as z.infer<typeof adminPizzaQuerySchema>;
        const pizzas = await catalogService.listPizzas({
          categorySlug: query.categorySlug,
          onlyActive: query.onlyActive === undefined ? undefined : query.onlyActive === 'true',
          onlyFeatured:
            query.onlyFeatured === undefined ? undefined : query.onlyFeatured === 'true',
        });
        res.status(200).json({ success: true, pizzas });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pizzas',
    limiters.write,
    requireCsrfToken,
    validateRequest({ body: createPizzaSchema }),
    async (req, res, next) => {
      try {
        const pizza = await catalogService.createPizza(req.body);
        res.status(201).json({ success: true, pizza });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/pizzas/:pizzaId',
    limiters.write,
    requireCsrfToken,
    validateRequest({ params: pizzaIdParamSchema, body: updatePizzaSchema }),
    async (req, res, next) => {
      try {
        const { pizzaId } = req.params as unknown as z.infer<typeof pizzaIdParamSchema>;
        const pizza = await catalogService.updatePizza(pizzaId, req.body);
        res.status(200).json({ success: true, pizza });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
