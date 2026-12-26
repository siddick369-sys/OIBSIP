import type { NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../../config/env';
import type { Logger } from '../../config/logger';
import { AppError } from '../errors/AppError';

function normalizeError(err: unknown): AppError | null {
  if (err instanceof AppError) {
    return err;
  }
  if (
    err instanceof Error &&
    (('type' in err && (err as { type?: unknown }).type === 'entity.too.large') ||
      ('status' in err && (err as { status?: unknown }).status === 413))
  ) {
    return new AppError('Request payload too large', 413, 'PAYLOAD_TOO_LARGE');
  }
  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400
  ) {
    return new AppError('Malformed JSON request body', 400, 'INVALID_JSON');
  }
  if (err instanceof Error && err.name === 'CastError') {
    return new AppError('Invalid resource identifier', 400, 'INVALID_ID');
  }
  return null;
}

export function createErrorHandler(config: AppConfig, logger: Logger) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const appError = normalizeError(err);
    const statusCode = appError ? appError.statusCode : 500;
    const code = appError ? appError.code : 'INTERNAL_ERROR';
    const isProd = config.NODE_ENV === 'production';

    const message =
      appError && appError.isOperational
        ? appError.message
        : isProd
          ? 'An unexpected internal error occurred.'
          : err instanceof Error
            ? err.message
            : 'Internal server error';

    logger.error('Request failed', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      statusCode,
      code,
      errorMessage: err instanceof Error ? err.message : String(err),
      ...(isProd ? {} : { stack: err instanceof Error ? err.stack : undefined }),
    });

    res.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
        requestId: req.requestId,
      },
    });
  };
}
