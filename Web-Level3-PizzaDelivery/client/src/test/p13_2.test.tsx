import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { ProfilePage } from '../pages/ProfilePage';
import { authService } from '../services/authService';
import { catalogService } from '../services/catalogService';
import { loyaltyService } from '../services/loyaltyService';
import { orderService } from '../services/orderService';
import { reviewService } from '../services/reviewService';
import type { BackendOrder, BackendOrderStatus, BackendPaymentStatus } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: {
    getMe: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    changePassword: vi.fn(),
    resendVerification: vi.fn(),
  },
}));

vi.mock('../services/loyaltyService', () => ({
  loyaltyService: {
    getSummary: vi.fn(),
    getRewards: vi.fn(),
    getTransactions: vi.fn(),
  },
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

vi.mock('../services/catalogService', () => ({
  catalogService: { getCategories: vi.fn(), getPizzas: vi.fn(), getIngredients: vi.fn() },
}));

vi.mock('../services/reviewService', () => ({
  reviewService: {
    getPizzaSummaries: vi.fn(),
    getPublicPizzaReviews: vi.fn(),
    getEligibility: vi.fn(),
    createReview: vi.fn(),
    updateOwnReview: vi.fn(),
    getAdminReviews: vi.fn(),
    moderateAdminReview: vi.fn(),
  },
}));

function makeOrder(
  status: BackendOrderStatus,
  paymentStatus: BackendPaymentStatus,
  verifiedByBackend: boolean,
  needsReconciliation = false,
): BackendOrder {
  return {
    id: 'ord-p132',
    orderNumber: 'SC-20261226-P132',
    userId: 'cust-1',
    customerName: 'Aarav Mehta',
    phone: '9876543210',
    deliveryAddress: 'Bengaluru',
    items: [
      {
        itemType: 'catalog',
        pizzaId: 'pizza-1',
        name: 'Margherita Classica',
        description: '',
        quantity: 1,
        unitPriceInr: 299,
        lineTotalInr: 299,
        ingredientSnapshots: [],
      },
    ],
    subtotalInr: 299,
    deliveryFeeInr: 49,
    totalInr: 348,
    status,
    statusHistory: [
      { status, changedAt: '2026-12-26T10:00:00.000Z', changedBy: 'system', note: '' },
    ],
    payment: {
      provider: 'Razorpay',
      mode: 'TEST',
      currency: 'INR',
      status: paymentStatus,
      amountInr: 348,
      razorpayOrderId: 'order_123',
      razorpayPaymentId: verifiedByBackend ? 'pay_123' : null,
      verifiedByBackend,
      verifiedAt: verifiedByBackend ? '2026-12-26T10:00:00.000Z' : null,
      needsReconciliation,
    },
    inventoryDeducted: verifiedByBackend,
    idempotencyKey: null,
    createdAt: '2026-12-26T09:55:00.000Z',
    updatedAt: '2026-12-26T10:00:00.000Z',
  };
}

describe('P13.2 — Loyalty Visibility (D5) & Admin Lazy-Loading (D4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      sessionId: 'sess-1',
      user: {
        id: 'cust-1',
        email: 'cust@example.com',
        fullName: 'Aarav Mehta',
        role: 'customer',
        isEmailVerified: true,
        permissions: ['orders:read_own', 'orders:create', 'profile:manage_own'],
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('D5 (ProfilePage): displays loading state, real backend loyalty balance, and View Rewards link', async () => {
    let resolveSummary!: (val: Awaited<ReturnType<typeof loyaltyService.getSummary>>) => void;
    vi.mocked(loyaltyService.getSummary).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSummary = resolve;
        }),
    );

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <ProfilePage />
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Loading loyalty balance...')).toBeInTheDocument();

    resolveSummary({
      balancePoints: 180,
      lifetimeEarnedPoints: 200,
      lifetimeReversedPoints: 20,
      rewardsCount: 3,
      policy: {
        pointsPerUnit: 1,
        inrPerUnit: 10,
        minOrderSubtotalInr: 10,
        redemptionSupported: false,
      },
    });

    expect(await screen.findByTestId('profile-loyalty-balance')).toHaveTextContent('180 pts');
    expect(screen.getByText(/200 pts lifetime earned/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view rewards/i })).toHaveAttribute('href', '/loyalty');
  });

  it('D5 (ProfilePage): degrades gracefully on loyalty API error without blocking profile or faking 0 pts', async () => {
    vi.mocked(loyaltyService.getSummary).mockRejectedValueOnce(
      new Error('Loyalty service offline'),
    );

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <ProfilePage />
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Loyalty service offline')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-loyalty-balance')).not.toBeInTheDocument();
    expect(screen.getAllByText('Aarav Mehta').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('cust@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update Password' })).toBeInTheDocument();
  });

  it('D5 (OrderDetailPage): shows View Rewards link ONLY for verified paid non-cancelled orders without inventing points', async () => {
    vi.mocked(orderService.getOrderById).mockResolvedValueOnce(
      makeOrder('Received', 'Paid (Test Mode)', true, false),
    );

    const first = render(
      <MemoryRouter initialEntries={['/orders/ord-p132']}>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <Routes>
                <Route path="/orders/:orderId" element={<OrderDetailPage />} />
              </Routes>
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    const rewardsLink = await screen.findByRole('link', { name: /view rewards/i });
    expect(rewardsLink).toHaveAttribute('href', '/loyalty');
    first.unmount();

    for (const ineligible of [
      makeOrder('Pending Payment', 'Pending', false, false),
      makeOrder('Failed', 'Failed', false, false),
      makeOrder('Cancelled', 'Paid (Test Mode)', true, false),
      makeOrder('Received', 'Paid (Test Mode)', true, true),
    ]) {
      vi.mocked(orderService.getOrderById).mockResolvedValueOnce(ineligible);
      const run = render(
        <MemoryRouter initialEntries={['/orders/ord-p132']}>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <Routes>
                  <Route path="/orders/:orderId" element={<OrderDetailPage />} />
                </Routes>
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>,
      );
      await screen.findByText('Order Item Snapshots');
      expect(screen.queryByRole('link', { name: /view rewards/i })).not.toBeInTheDocument();
      run.unmount();
    }
  });

  it('D4 (App): preserves public/404 routes, RBAC denial on /admin, and lazy-loads admin routes for authorized admins', async () => {
    vi.mocked(catalogService.getCategories).mockResolvedValue([]);
    vi.mocked(catalogService.getPizzas).mockResolvedValue([]);
    vi.mocked(reviewService.getPizzaSummaries).mockResolvedValue({});

    // Customer denied on /admin
    window.history.pushState({}, '', '/admin');
    const custRun = render(<App />);
    expect(await screen.findByText('Administrator Access Required')).toBeInTheDocument();
    custRun.unmount();

    // 404 route works
    window.history.pushState({}, '', '/non-existent-p132');
    const notFoundRun = render(<App />);
    expect(await screen.findByText('Page Not Found')).toBeInTheDocument();
    notFoundRun.unmount();

    // Authorized admin loads lazy /admin/reviews route
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      sessionId: 'sess-admin',
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        fullName: 'Store Admin',
        role: 'admin',
        isEmailVerified: true,
        permissions: [
          'orders:read_own',
          'orders:create',
          'profile:manage_own',
          'admin:dashboard',
          'admin:catalog',
          'admin:inventory',
          'admin:orders',
          'admin:settings',
        ],
      },
    });
    vi.mocked(reviewService.getAdminReviews).mockResolvedValue({
      reviews: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });

    window.history.pushState({}, '', '/admin/reviews');
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'Review Moderation' }),
    ).toBeInTheDocument();
  });
});
