import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { ORDER_POLL_INTERVAL_MS } from '../hooks/useOrderPolling';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { authService } from '../services/authService';
import { orderService } from '../services/orderService';
import type { BackendOrder, BackendOrderStatus, BackendPaymentStatus } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: { getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}));

vi.mock('../services/orderService', () => ({
  orderService: {
    getOrderById: vi.fn(),
    getOrders: vi.fn(),
    quoteCart: vi.fn(),
    createOrder: vi.fn(),
    createRazorpayOrder: vi.fn(),
    verifyRazorpayPayment: vi.fn(),
  },
}));

function makeOrder(
  status: BackendOrderStatus,
  paymentStatus: BackendPaymentStatus = 'Paid (Test Mode)',
  overrides: Partial<BackendOrder> = {},
): BackendOrder {
  return {
    id: 'ord-track-1',
    orderNumber: 'SC-2026-0042',
    userId: 'u1',
    customerName: 'Aarav Mehta',
    phone: '9876543210',
    deliveryAddress: 'Flat 402, Indiranagar, Bengaluru 560038',
    items: [
      {
        itemType: 'catalog',
        pizzaId: 'p1',
        name: 'Margherita Classica',
        description: 'San Marzano tomato & mozzarella',
        quantity: 2,
        unitPriceInr: 299,
        lineTotalInr: 598,
        ingredientSnapshots: [],
      },
    ],
    subtotalInr: 598,
    deliveryFeeInr: 40,
    totalInr: 638,
    status,
    statusHistory: [
      {
        status: 'Pending Payment',
        changedAt: '2026-12-23T15:00:00.000Z',
        changedBy: 'u1',
        note: 'Order created with server-verified pricing',
      },
      ...(status !== 'Pending Payment'
        ? [
            {
              status,
              changedAt: '2026-12-23T15:05:00.000Z',
              changedBy: 'admin-1',
              note: `Transitioned to ${status}`,
            },
          ]
        : []),
    ],
    payment: {
      provider: 'Razorpay',
      mode: 'TEST',
      currency: 'INR',
      status: paymentStatus,
      amountInr: 638,
      razorpayOrderId: 'order_rzp_track_1',
      razorpayPaymentId: paymentStatus === 'Paid (Test Mode)' ? 'pay_rzp_track_1' : null,
      verifiedByBackend: paymentStatus === 'Paid (Test Mode)',
      verifiedAt: paymentStatus === 'Paid (Test Mode)' ? '2026-12-23T15:01:00.000Z' : null,
    },
    inventoryDeducted: status !== 'Pending Payment' && status !== 'Failed',
    idempotencyKey: 'idem-track-1',
    createdAt: '2026-12-23T15:00:00.000Z',
    updatedAt: '2026-12-23T15:05:00.000Z',
    ...overrides,
  };
}

function renderOrderDetail(orderId = 'ord-track-1') {
  return render(
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[`/orders/${orderId}`]}>
            <Routes>
              <Route path="/orders/:orderId" element={<OrderDetailPage />} />
              <Route path="/orders" element={<div>Orders List</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('P10 Advanced Order Tracking (OrderDetailPage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      user: {
        id: 'u1',
        email: 'aarav@example.in',
        fullName: 'Aarav Mehta',
        role: 'customer',
        isEmailVerified: true,
        permissions: ['orders:create', 'orders:read_own'],
      },
      sessionId: 's1',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<[BackendOrderStatus, BackendPaymentStatus, string | null]>([
    ['Pending Payment', 'Pending', null],
    ['Received', 'Paid (Test Mode)', 'Received'],
    ['In Kitchen', 'Paid (Test Mode)', 'In Kitchen'],
    ['Out for Delivery', 'Paid (Test Mode)', 'Out for Delivery'],
    ['Delivered', 'Paid (Test Mode)', null],
    ['Cancelled', 'Cancelled', null],
    ['Failed', 'Failed', null],
  ])(
    'renders timeline and independent payment status for %s (%s)',
    async (orderStatus, paymentStatus, expectedCurrentStep) => {
      vi.mocked(orderService.getOrderById).mockResolvedValue(makeOrder(orderStatus, paymentStatus));

      renderOrderDetail();
      await flushMicrotasks();

      expect(screen.getByText(/SC-2026-0042/)).toBeInTheDocument();
      const paymentLabel = screen.getByText('Payment Status');
      expect(within(paymentLabel.parentElement!).getByText(paymentStatus)).toBeInTheDocument();

      if (expectedCurrentStep) {
        const currentEl = document.querySelector('[aria-current="step"]');
        expect(currentEl).not.toBeNull();
        expect(currentEl?.textContent).toContain(expectedCurrentStep);
      } else {
        expect(document.querySelector('[aria-current="step"]')).toBeNull();
      }

      if (orderStatus === 'Pending Payment') {
        expect(screen.getByText(/Awaiting Payment Verification/i)).toBeInTheDocument();
      }
      if (orderStatus === 'Cancelled' || orderStatus === 'Failed') {
        expect(screen.getByText(new RegExp(`Order ${orderStatus}`, 'i'))).toBeInTheDocument();
      }
      if (orderStatus === 'Delivered') {
        expect(screen.getByText('Tracking complete')).toBeInTheDocument();
      }
    },
  );

  it('polls active orders every 12s, announces status updates, and stops on terminal Delivered status', async () => {
    vi.mocked(orderService.getOrderById)
      .mockResolvedValueOnce(makeOrder('Received'))
      .mockResolvedValueOnce(makeOrder('In Kitchen'))
      .mockResolvedValueOnce(makeOrder('Delivered'));

    renderOrderDetail();
    await flushMicrotasks();

    expect(orderService.getOrderById).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Auto-refreshing every 12s/i)).toBeInTheDocument();

    // Advance 12s -> poll 2 returns In Kitchen
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS);
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Order SC-2026-0042 status updated to In Kitchen.')).toBeInTheDocument();

    // Advance 12s -> poll 3 returns Delivered (terminal)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS);
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Tracking complete')).toBeInTheDocument();

    // Advance another 60s -> no further polling for terminal status
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(3);
  });

  it('pauses polling when tab is hidden and refreshes immediately when visible again', async () => {
    let visibility: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });

    vi.mocked(orderService.getOrderById)
      .mockResolvedValueOnce(makeOrder('In Kitchen'))
      .mockResolvedValueOnce(makeOrder('Out for Delivery'));

    renderOrderDetail();
    await flushMicrotasks();
    expect(orderService.getOrderById).toHaveBeenCalledTimes(1);

    // Hide tab -> no polling should occur even after 60s
    visibility = 'hidden';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(1);

    // Show tab -> triggers immediate refresh
    visibility = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Order SC-2026-0042 status updated to Out for Delivery.')).toBeInTheDocument();
  });

  it('preserves last valid order on temporary poll failure, backs off, and recovers', async () => {
    vi.mocked(orderService.getOrderById)
      .mockResolvedValueOnce(makeOrder('In Kitchen'))
      .mockRejectedValueOnce({ status: 503, message: 'Service temporarily unavailable', isRetryable: true })
      .mockResolvedValueOnce(makeOrder('Out for Delivery'));

    renderOrderDetail();
    await flushMicrotasks();
    expect(orderService.getOrderById).toHaveBeenCalledTimes(1);

    // First poll at 12s fails -> shows warning but preserves order details
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS);
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert')).toHaveTextContent(/Unable to refresh live status/i);
    expect(screen.getByText(/Margherita Classica/)).toBeInTheDocument();

    // Bounded backoff: still 12s for first failure (2^0 * 12s = 12s)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS);
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Order SC-2026-0042 status updated to Out for Delivery.')).toBeInTheDocument();
  });

  it('prevents overlapping requests and cleans up timers/abort signals on unmount', async () => {
    let resolveFirst!: (val: BackendOrder) => void;
    const firstPromise = new Promise<BackendOrder>((resolve) => {
      resolveFirst = resolve;
    });
    let capturedSignal: AbortSignal | undefined;

    vi.mocked(orderService.getOrderById).mockImplementation((_id, signal) => {
      capturedSignal = signal;
      return firstPromise;
    });

    const { unmount } = renderOrderDetail();
    expect(orderService.getOrderById).toHaveBeenCalledTimes(1);

    // Visibility change while initial request is still in-flight must NOT start a duplicate request
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(orderService.getOrderById).toHaveBeenCalledTimes(1);

    // Unmount aborts in-flight request
    unmount();
    expect(capturedSignal?.aborted).toBe(true);

    // Resolve lingering promise safely without errors
    await act(async () => {
      resolveFirst(makeOrder('Received'));
      await Promise.resolve();
    });
  });

  it('renders loading skeleton, 403 access denied, 404 not found, and initial error with retry', async () => {
    // Loading state
    vi.mocked(orderService.getOrderById).mockImplementation(() => new Promise(() => {}));
    const { unmount } = renderOrderDetail();
    expect(screen.getByLabelText('Loading content')).toBeInTheDocument();
    unmount();

    // 403 Access denied
    vi.mocked(orderService.getOrderById).mockRejectedValueOnce({ status: 403, message: 'Forbidden' });
    const view403 = renderOrderDetail();
    await flushMicrotasks();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    view403.unmount();

    // 404 Not found
    vi.mocked(orderService.getOrderById).mockRejectedValueOnce({ status: 404, message: 'Order not found' });
    const view404 = renderOrderDetail();
    await flushMicrotasks();
    expect(screen.getByText('Order not found')).toBeInTheDocument();
    view404.unmount();

    // Initial 500 error + manual retry
    vi.mocked(orderService.getOrderById)
      .mockRejectedValueOnce({ status: 500, message: 'Server error' })
      .mockResolvedValueOnce(makeOrder('Received'));
    renderOrderDetail();
    await flushMicrotasks();
    expect(screen.getByText('Could not load order')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try Again/i }));
    await flushMicrotasks();
    expect(screen.getAllByText(/SC-2026-0042/).length).toBeGreaterThan(0);
  });
});
