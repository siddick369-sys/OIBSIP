import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError(
      `Route not found: ${req.method} ${req.originalUrl.split('?')[0]}`,
      404,
      'NOT_FOUND',
    ),
  );
}
