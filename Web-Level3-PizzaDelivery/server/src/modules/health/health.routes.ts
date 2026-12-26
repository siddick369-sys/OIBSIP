import { Router } from 'express';
import type { DatabaseHealthProvider } from './health.controller';
import { createHealthController } from './health.controller';

export function createHealthRouter(checkDb?: DatabaseHealthProvider): Router {
  const router = Router();
  const controller = createHealthController(checkDb);

  router.get('/', controller.getHealth);
  router.get('/live', controller.getLiveness);
  router.get('/ready', controller.getReadiness);

  return router;
}
