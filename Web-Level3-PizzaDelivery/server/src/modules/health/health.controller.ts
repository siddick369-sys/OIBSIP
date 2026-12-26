import type { Request, Response } from 'express';
import { getDatabaseHealth, type DatabaseHealth } from '../../config/database';

export type DatabaseHealthProvider = () => DatabaseHealth;

export function createHealthController(
  checkDb: DatabaseHealthProvider = getDatabaseHealth,
) {
  const getLiveness = (_req: Request, res: Response): void => {
    res.status(200).json({
      status: 'alive',
      service: 'slicecraft-api',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };

  const getReadiness = (_req: Request, res: Response): void => {
    const db = checkDb();
    const statusCode = db.isConnected ? 200 : 503;
    res.status(statusCode).json({
      status: db.isConnected ? 'ready' : 'not_ready',
      service: 'slicecraft-api',
      checks: {
        database: db.status,
      },
      timestamp: new Date().toISOString(),
    });
  };

  const getHealth = (_req: Request, res: Response): void => {
    const db = checkDb();
    const statusCode = db.isConnected ? 200 : 503;
    res.status(statusCode).json({
      status: db.isConnected ? 'ok' : 'degraded',
      service: 'slicecraft-api',
      uptimeSeconds: Math.floor(process.uptime()),
      checks: {
        database: db.status,
      },
      timestamp: new Date().toISOString(),
    });
  };

  return { getLiveness, getReadiness, getHealth };
}
