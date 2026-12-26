import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { getConfig } from './config/env';
import { createLogger } from './config/logger';
import { MongooseAuthRepository } from './modules/auth/auth.repository';
import { loadJwtKeys } from './modules/auth/crypto/jwt';
import { createEmailService } from './modules/auth/email.service';
import { MongooseCatalogRepository } from './modules/catalog/catalog.repository';
import { MongooseInventoryRepository } from './modules/inventory/inventory.repository';
import { MongooseLoyaltyRepository } from './modules/loyalty/loyalty.repository';
import { MongooseOrderRepository } from './modules/orders/order.repository';
import { createRazorpayTestGateway } from './modules/orders/razorpay.gateway';
import { MongooseReviewRepository } from './modules/reviews/review.repository';

async function bootstrap(): Promise<void> {
  const config = getConfig();
  const logger = createLogger(config.LOG_LEVEL);
  const keys = await loadJwtKeys(config);
  const repo = new MongooseAuthRepository();
  const emailService = createEmailService(config, logger);
  const catalogRepo = new MongooseCatalogRepository();
  const inventoryRepo = new MongooseInventoryRepository();
  const loyaltyRepo = new MongooseLoyaltyRepository();
  const orderRepo = new MongooseOrderRepository();
  const reviewRepo = new MongooseReviewRepository();
  const razorpayGateway = createRazorpayTestGateway(config);

  const app = createApp({
    config,
    logger,
    authDeps: { repo, keys, emailService },
    businessDeps: {
      catalogRepo,
      inventoryRepo,
      loyaltyRepo,
      orderRepo,
      reviewRepo,
      paymentVerifier: razorpayGateway,
      razorpayOrderCreator: razorpayGateway,
      razorpayConfig: {
        keyId: config.RAZORPAY_KEY_ID,
        keySecret: config.RAZORPAY_KEY_SECRET,
        webhookSecret: config.RAZORPAY_WEBHOOK_SECRET,
      },
    },
  });

  // Attempt MongoDB connection without crashing the process; /health/ready reports 503 if unavailable
  await connectDatabase(config.MONGODB_URI, logger);

  const server = app.listen(config.PORT, () => {
    logger.info('SLICECRAFT API server started', {
      port: config.PORT,
      env: config.NODE_ENV,
      apiPrefix: config.API_PREFIX,
    });
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info('Shutdown signal received', { signal });
    server.close(async () => {
      await disconnectDatabase(logger);
      logger.info('Server shutdown complete');
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Fatal startup error';
  console.error(JSON.stringify({ timestamp: new Date().toISOString(), level: 'error', message }));
  process.exit(1);
});
