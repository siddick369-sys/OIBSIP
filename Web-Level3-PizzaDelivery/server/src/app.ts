import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { AppError } from './common/errors/AppError';
import { createErrorHandler } from './common/middleware/errorHandler';
import { notFoundHandler } from './common/middleware/notFoundHandler';
import { requestIdMiddleware } from './common/middleware/requestId';
import { createRequestLogger } from './common/middleware/requestLogger';
import type { AppConfig } from './config/env';
import type { Logger } from './config/logger';
import { createAuthRouter, type AuthRouterDeps } from './modules/auth/auth.routes';
import { createOriginCheckMiddleware } from './modules/auth/csrf.middleware';
import type { DatabaseHealthProvider } from './modules/health/health.controller';
import { createHealthRouter } from './modules/health/health.routes';
import { createV1Router, type V1BusinessDeps } from './routes/v1';

export interface CreateAppOptions {
  config: AppConfig;
  logger: Logger;
  checkDb?: DatabaseHealthProvider;
  authDeps?: Omit<AuthRouterDeps, 'config' | 'logger'>;
  businessDeps?: V1BusinessDeps;
  configureExtraRoutes?: (app: Express) => void;
}

export function createApp({
  config,
  logger,
  checkDb,
  authDeps,
  businessDeps,
  configureExtraRoutes,
}: CreateAppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  if (config.TRUST_PROXY > 0) {
    app.set('trust proxy', config.TRUST_PROXY);
  }

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(cookieParser());

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === config.CLIENT_URL) {
          callback(null, true);
          return;
        }
        callback(new AppError('Origin not allowed by CORS policy', 403, 'CORS_FORBIDDEN'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token'],
    }),
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(createOriginCheckMiddleware(config));
  app.use(createRequestLogger(logger));

  app.use('/health', createHealthRouter(checkDb));

  let authenticateMiddleware: ReturnType<typeof createAuthRouter>['authenticate'] | undefined;
  if (authDeps) {
    const { router: authRouter, authenticate } = createAuthRouter({
      ...authDeps,
      config,
      logger,
    });
    authenticateMiddleware = authenticate;
    app.use(`${config.API_PREFIX}/auth`, authRouter);
  }

  app.use(
    config.API_PREFIX,
    createV1Router({
      authenticate: authenticateMiddleware,
      businessDeps,
    }),
  );

  if (configureExtraRoutes) {
    configureExtraRoutes(app);
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(config, logger));

  return app;
}
