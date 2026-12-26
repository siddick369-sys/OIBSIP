import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiError } from '../services/apiClient';
import { orderService } from '../services/orderService';
import type { BackendOrder, BackendOrderStatus } from '../types/api';

export const ORDER_POLL_INTERVAL_MS = 12_000;
export const ORDER_POLL_MAX_BACKOFF_MS = 60_000;

const ACTIVE_ORDER_STATUSES = new Set<BackendOrderStatus>([
  'Pending Payment',
  'Received',
  'In Kitchen',
  'Out for Delivery',
]);

export function isActiveOrderStatus(status: BackendOrderStatus): boolean {
  return ACTIVE_ORDER_STATUSES.has(status);
}

export function isTerminalOrderStatus(status: BackendOrderStatus): boolean {
  return !isActiveOrderStatus(status);
}

function isFatalOrderError(status: number | null | undefined): boolean {
  return status === 401 || status === 403 || status === 404;
}

function computeBackoffMs(consecutiveFailures: number, retryAfterSeconds?: number): number {
  const exponential = Math.min(
    ORDER_POLL_MAX_BACKOFF_MS,
    ORDER_POLL_INTERVAL_MS * Math.pow(2, Math.max(0, consecutiveFailures - 1)),
  );
  if (typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.min(ORDER_POLL_MAX_BACKOFF_MS, Math.max(ORDER_POLL_INTERVAL_MS, retryAfterSeconds * 1000));
  }
  return exponential;
}

export interface UseOrderPollingResult {
  order: BackendOrder | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  errorStatus: number | null;
  refreshWarning: string | null;
  lastRefreshedAt: Date | null;
  isPollingActive: boolean;
  statusAnnouncement: string;
  refresh: () => Promise<void>;
}

export function useOrderPolling(orderId: string | undefined): UseOrderPollingResult {
  const [order, setOrder] = useState<BackendOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  const orderRef = useRef<BackendOrder | null>(null);
  const inFlightRef = useRef(false);
  const failuresRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const activeControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const clearPollTimer = useCallback(() => {
    if (timerRef.current !== null) {
      globalThis.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const fetchOrder = useCallback(
    async (mode: 'initial' | 'poll' | 'manual') => {
      if (!orderId) {
        setError('Order ID is missing.');
        setErrorStatus(400);
        setLoading(false);
        return;
      }

      if (inFlightRef.current) {
        return;
      }

      inFlightRef.current = true;
      const controller = new AbortController();
      activeControllerRef.current = controller;

      if (mode === 'initial') {
        setLoading(true);
        setError(null);
        setErrorStatus(null);
        setRefreshWarning(null);
      } else {
        setRefreshing(true);
      }

      try {
        const fetched = await orderService.getOrderById(orderId, controller.signal);
        if (!mountedRef.current || controller.signal.aborted) return;

        const previousStatus = orderRef.current?.status;
        orderRef.current = fetched;
        failuresRef.current = 0;

        setOrder(fetched);
        setError(null);
        setErrorStatus(null);
        setRefreshWarning(null);
        setLastRefreshedAt(new Date());

        if (previousStatus && previousStatus !== fetched.status) {
          setStatusAnnouncement(`Order ${fetched.orderNumber} status updated to ${fetched.status}.`);
        } else if (mode === 'manual') {
          setStatusAnnouncement(`Order ${fetched.orderNumber} refreshed. Current status: ${fetched.status}.`);
        }
      } catch (err) {
        if (!mountedRef.current || controller.signal.aborted) return;
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }

        const apiErr = err as ApiError;
        const status = apiErr.status ?? null;
        const message = apiErr.message ?? 'Unable to load order details.';

        if (mode === 'initial' || !orderRef.current || isFatalOrderError(status)) {
          orderRef.current = null;
          setOrder(null);
          setErrorStatus(status);
          setError(message);
          setRefreshWarning(null);
          clearPollTimer();
        } else {
          failuresRef.current += 1;
          setRefreshWarning(
            `Unable to refresh live status (${message}). Showing last known order details.`,
          );
          if (mode === 'manual') {
            setStatusAnnouncement(`Refresh failed: ${message}`);
          }
        }
      } finally {
        if (activeControllerRef.current === controller) {
          activeControllerRef.current = null;
        }
        inFlightRef.current = false;
        if (mountedRef.current && !controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [orderId, clearPollTimer],
  );

  const scheduleNextPoll = useCallback(() => {
    clearPollTimer();
    const current = orderRef.current;
    if (!current || isTerminalOrderStatus(current.status)) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }

    const delayMs =
      failuresRef.current > 0
        ? computeBackoffMs(failuresRef.current)
        : ORDER_POLL_INTERVAL_MS;

    timerRef.current = globalThis.setTimeout(async () => {
      await fetchOrder('poll');
      if (mountedRef.current) {
        scheduleNextPoll();
      }
    }, delayMs);
  }, [clearPollTimer, fetchOrder]);

  useEffect(() => {
    mountedRef.current = true;
    orderRef.current = null;
    failuresRef.current = 0;
    setOrder(null);
    setLastRefreshedAt(null);
    setStatusAnnouncement('');

    void (async () => {
      await fetchOrder('initial');
      if (mountedRef.current) {
        scheduleNextPoll();
      }
    })();

    return () => {
      mountedRef.current = false;
      clearPollTimer();
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
      inFlightRef.current = false;
    };
  }, [orderId, fetchOrder, scheduleNextPoll, clearPollTimer]);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearPollTimer();
        return;
      }

      const current = orderRef.current;
      if (!current || isTerminalOrderStatus(current.status)) {
        return;
      }

      void (async () => {
        await fetchOrder('poll');
        if (mountedRef.current) {
          scheduleNextPoll();
        }
      })();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearPollTimer, fetchOrder, scheduleNextPoll]);

  const refresh = useCallback(async () => {
    clearPollTimer();
    await fetchOrder('manual');
    if (mountedRef.current) {
      scheduleNextPoll();
    }
  }, [clearPollTimer, fetchOrder, scheduleNextPoll]);

  const isPollingActive = Boolean(order && isActiveOrderStatus(order.status) && !error);

  return {
    order,
    loading,
    refreshing,
    error,
    errorStatus,
    refreshWarning,
    lastRefreshedAt,
    isPollingActive,
    statusAnnouncement,
    refresh,
  };
}
