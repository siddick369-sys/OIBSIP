import mongoose from 'mongoose';
import type { Logger } from './logger';

export interface DatabaseHealth {
  isConnected: boolean;
  readyState: number;
  status: 'connected' | 'connecting' | 'disconnected' | 'disconnecting';
}

const STATE_LABELS: Record<number, DatabaseHealth['status']> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;

export function getDatabaseHealth(): DatabaseHealth {
  const readyState = mongoose.connection.readyState;
  return {
    isConnected: readyState === 1,
    readyState,
    status: STATE_LABELS[readyState] ?? 'disconnected',
  };
}

export async function connectDatabase(uri: string, logger: Logger): Promise<boolean> {
  if (!listenersAttached) {
    mongoose.connection.on('connected', () => {
      logger.info('MongoDB connection established');
    });
    mongoose.connection.on('reconnected', () => {
      logger.info('MongoDB connection re-established');
    });
    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });
    mongoose.connection.on('error', (err: Error) => {
      logger.error('MongoDB connection error', { errorName: err.name, errorMessage: err.message });
    });
    listenersAttached = true;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown MongoDB error';
    logger.error('Initial MongoDB connection failed; readiness will report 503 until connected', {
      errorMessage: message,
    });
    return false;
  }
}

export async function disconnectDatabase(logger: Logger): Promise<void> {
  if (mongoose.connection.readyState === 0) return;
  try {
    await mongoose.connection.close();
    logger.info('MongoDB connection closed cleanly');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown disconnect error';
    logger.error('Error while closing MongoDB connection', { errorMessage: message });
  }
}
