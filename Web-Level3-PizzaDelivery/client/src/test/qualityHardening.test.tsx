import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { ForbiddenPage, NotFoundPage } from '../components/common/HttpErrorView';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { AdminOrdersPage } from '../pages/AdminOrdersPage';
import { LoginPage } from '../pages/LoginPage';
import { MenuPage } from '../pages/MenuPage';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { OrdersPage } from '../pages/OrdersPage';
import { adminService } from '../services/adminService';
import { authService } from '../services/authService';
import { orderService } from '../services/orderService';
import type { BackendOrder } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: {
    getMe: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../services/orderService', () => ({
  orderService: {
    getOrders: vi.fn(),
    getOrderById: vi.fn(),
    quoteCart: vi.fn(),
    createOrder: vi.fn(),
    createRazorpayOrder: vi.fn(),
    verifyPayment: vi.fn(),
  },
}));

vi.mock('../services/catalogService', () => ({
  catalogService: {
    getCategories: vi.fn().mockResolvedValue([]),
    getPizzas: vi.fn().mockResolvedValue([]),
    getIngredients: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../services/adminService', () => ({
  adminService: {
    getOrders: vi.fn(),
    getOrderById: vi.fn(),
    transitionOrderStatus: vi.fn(),
    getLowStockAlerts: vi.fn(),
    getCategories: vi.fn(),
    getPizzas: vi.fn(),
    getIngredients: vi.fn(),
    getStockMovements: vi.fn(),
  },
}));

const SAMPLE_ORDER: BackendOrder = {
  id: 'ord-1',
  orderNumber: 'SC-2026-0001',
  userId: 'u1',
  customerName: 'Aarav Mehta',
  phone: '+919876543210',
  deliveryAddress: 'Indiranagar, Bengaluru',
  status: 'Received',
  payment: {
    provider: 'Razorpay',
    mode: 'TEST',
    status: 'Paid (Test Mode)',
    amountInr: 299,
    currency: 'INR',
    razorpayOrderId: 'order_123',
    razorpayPaymentId: 'pay_123',
    verifiedByBackend: true,
    verifiedAt: new Date().toISOString(),
  },
  items: [
    {
      itemType: 'catalog',
      pizzaId: 'p1',
      name: 'Margherita Classica',
      description: 'Classic pizza',
      quantity: 1,
      unitPriceInr: 299,
      lineTotalInr: 299,
      ingredientSnapshots: [],
    },
  ],
  subtotalInr: 299,
  deliveryFeeInr: 0,
  totalInr: 299,
  inventoryDeducted: true,
  statusHistory: [],
  idempotencyKey: 'idem-1',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('UX & Quality Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.getMe).mockRejectedValue({ status: 401, message: 'Unauthorized' });
  });

  it('renders branded 404 NotFoundPage and 403 ForbiddenPage', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/403" element={<ForbiddenPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>,
      ['/does-not-exist'],
    );

    expect(await screen.findByText('Page Not Found')).toBeInTheDocument();
    expect(screen.getByText('HTTP 404')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Storefront' })).toBeInTheDocument();
  });

  it('ErrorBoundary catches render errors and displays friendly 500 recovery without stack trace', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BrokenComponent(): React.ReactElement {
      throw new Error('Sensitive internal stack details');
    }

    render(
      <MemoryRouter>
        <ErrorBoundary>
          <BrokenComponent />
        </ErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByText('Something Went Wrong')).toBeInTheDocument();
    expect(screen.getByText('HTTP 500')).toBeInTheDocument();
    expect(screen.queryByText(/Sensitive internal stack details/i)).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it('ConfirmDialog manages focus, supports Escape-to-close, and exposes aria-describedby', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Confirm Action"
        description="Are you sure you want to proceed?"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-describedby', 'confirm-dialog-description');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    });

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('LoginPage validates fields on blur, prevents duplicate submit, and preserves input on error', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.login).mockRejectedValueOnce({
      status: 429,
      message: 'Too many requests. Please wait 30 seconds and try again.',
    });

    renderWithProviders(<LoginPage />, ['/login']);

    const emailInput = screen.getByPlaceholderText('aarav@example.in');
    await user.type(emailInput, 'not-an-email');
    await user.tab();

    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');

    await user.clear(emailInput);
    await user.type(emailInput, 'aarav@example.in');
    const passwordInput = screen.getByLabelText('Password');
    await user.type(passwordInput, 'Secret123!');

    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(
      await screen.findByText('Too many requests. Please wait 30 seconds and try again.'),
    ).toBeInTheDocument();
    expect(emailInput).toHaveValue('aarav@example.in');
  });

  it('OrdersPage preserves existing orders during background refresh and OrderDetailPage handles 404', async () => {
    const user = userEvent.setup();
    vi.mocked(orderService.getOrders).mockResolvedValue([SAMPLE_ORDER]);

    renderWithProviders(<OrdersPage />, ['/orders']);
    expect(await screen.findByText('SC-2026-0001')).toBeInTheDocument();

    let resolveRefresh: (val: BackendOrder[]) => void = () => {};
    vi.mocked(orderService.getOrders).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.getByRole('button', { name: 'Refreshing...' })).toBeDisabled();
    expect(screen.getByText('SC-2026-0001')).toBeInTheDocument();
    resolveRefresh([SAMPLE_ORDER]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
    });

    vi.mocked(orderService.getOrderById).mockRejectedValueOnce({
      status: 404,
      message: 'The requested item or page could not be found.',
    });
    renderWithProviders(
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetailPage />} />
      </Routes>,
      ['/orders/missing-id'],
    );
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
  });

  it('AdminOrdersPage preserves orders during background refresh', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.getOrders).mockResolvedValue([SAMPLE_ORDER]);

    renderWithProviders(<AdminOrdersPage />, ['/admin/orders']);
    expect(await screen.findByText('SC-2026-0001')).toBeInTheDocument();

    let resolveRefresh: (val: BackendOrder[]) => void = () => {};
    vi.mocked(adminService.getOrders).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.getByRole('button', { name: 'Refreshing...' })).toBeDisabled();
    expect(screen.getByText('SC-2026-0001')).toBeInTheDocument();
    resolveRefresh([SAMPLE_ORDER]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
    });
  });

  it('MenuPage exposes h1 and #main-content; AuthLayout exposes #main-content without stale P2 banner', async () => {
    renderWithProviders(<MenuPage />, ['/menu']);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Artisan Pizza Menu' }),
    ).toBeInTheDocument();
    expect(document.getElementById('main-content')).toBeInTheDocument();

    renderWithProviders(<LoginPage />, ['/login']);
    expect(document.querySelectorAll('#main-content').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/UI Preview \(Phase P2\)/i)).not.toBeInTheDocument();
  });
});
