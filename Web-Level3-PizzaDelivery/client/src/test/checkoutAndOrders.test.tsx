import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { CheckoutPage } from '../pages/CheckoutPage';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { OrdersPage } from '../pages/OrdersPage';
import { authService } from '../services/authService';
import { orderService } from '../services/orderService';
import * as razorpayHelper from '../services/razorpayCheckout';
import type { BackendOrder } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: { getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}));

vi.mock('../services/orderService', () => ({
  orderService: {
    quoteCart: vi.fn(),
    createOrder: vi.fn(),
    createRazorpayOrder: vi.fn(),
    verifyRazorpayPayment: vi.fn(),
    getOrders: vi.fn(),
    getOrderById: vi.fn(),
  },
}));

const MOCK_ORDER: BackendOrder = {
  id: 'ord-1',
  orderNumber: 'SC-1001',
  userId: 'u1',
  customerName: 'Aarav Mehta',
  phone: '9876543210',
  deliveryAddress: 'Flat 402, Indiranagar, Bengaluru 560038',
  items: [
    {
      itemType: 'catalog',
      pizzaId: 'p1',
      name: 'Margherita Classica',
      description: 'Classic',
      quantity: 1,
      unitPriceInr: 299,
      lineTotalInr: 299,
      ingredientSnapshots: [],
    },
  ],
  subtotalInr: 299,
  deliveryFeeInr: 40,
  totalInr: 339,
  status: 'Pending Payment',
  statusHistory: [],
  payment: {
    provider: 'Razorpay',
    mode: 'TEST',
    currency: 'INR',
    status: 'Pending',
    amountInr: 339,
    razorpayOrderId: 'order_rzp_123',
    razorpayPaymentId: null,
    verifiedByBackend: false,
    verifiedAt: null,
  },
  inventoryDeducted: false,
  idempotencyKey: 'idem-1',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function seedCartItem() {
  localStorage.setItem(
    'slicecraft_cart_v1',
    JSON.stringify([
      {
        id: 'catalog:p1',
        itemType: 'catalog',
        pizzaId: 'p1',
        name: 'Margherita Classica',
        subtitle: 'Classic',
        unitPriceInr: 299,
        quantity: 1,
        image: '/assets/menu-pepperoni.jpg',
      },
    ]),
  );
}

function renderAppRoute(initialEntry: string) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:orderId" element={<OrderDetailPage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('Checkout, Razorpay TEST Integration & Orders', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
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
    vi.mocked(orderService.quoteCart).mockResolvedValue({
      items: MOCK_ORDER.items,
      subtotalInr: 299,
      deliveryFeeInr: 40,
      totalInr: 339,
      currency: 'INR',
    });
  });

  it('validates delivery details and prevents duplicate submissions while verifying payment', async () => {
    const user = userEvent.setup();
    seedCartItem();

    vi.mocked(orderService.createOrder).mockResolvedValue(MOCK_ORDER);
    vi.mocked(orderService.createRazorpayOrder).mockResolvedValue({
      razorpayOrder: {
        razorpayOrderId: 'order_rzp_123',
        amountPaise: 33900,
        currency: 'INR',
        receipt: 'SC-1001',
        status: 'created',
        mode: 'TEST',
        keyId: 'rzp_test_12345',
      },
      order: MOCK_ORDER,
    });
    vi.mocked(orderService.verifyRazorpayPayment).mockResolvedValue({
      ...MOCK_ORDER,
      status: 'Received',
      payment: {
        ...MOCK_ORDER.payment,
        status: 'Paid (Test Mode)',
        razorpayPaymentId: 'pay_test_999',
        verifiedByBackend: true,
      },
    });

    vi.spyOn(razorpayHelper, 'loadRazorpayCheckoutScript').mockResolvedValue(true);
    window.Razorpay = class {
      constructor(private opts: razorpayHelper.RazorpayCheckoutOptions) {}
      open() {
        this.opts.handler({
          razorpay_order_id: 'order_rzp_123',
          razorpay_payment_id: 'pay_test_999',
          razorpay_signature: 'sig_test_1234567890abcdef',
        });
      }
      on() {}
    } as unknown as typeof window.Razorpay;

    renderAppRoute('/checkout');

    await waitFor(() => {
      expect(screen.getByText('Server Verified')).toBeInTheDocument();
    });

    // Empty phone/address triggers validation errors
    const payBtn = screen.getByRole('button', { name: /pay ₹339/i });
    await user.click(payBtn);
    expect(screen.getByText(/valid 10-digit phone/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/phone number/i), '9876543210');
    await user.type(
      screen.getByLabelText(/delivery address/i),
      'Flat 402, Indiranagar, Bengaluru 560038',
    );

    await user.click(payBtn);

    await waitFor(() => {
      expect(orderService.createOrder).toHaveBeenCalledTimes(1);
      expect(orderService.verifyRazorpayPayment).toHaveBeenCalledWith('ord-1', {
        razorpayOrderId: 'order_rzp_123',
        razorpayPaymentId: 'pay_test_999',
        razorpaySignature: 'sig_test_1234567890abcdef',
      });
      expect(screen.getByText(/order sc-1001 confirmed/i)).toBeInTheDocument();
    });
  });

  it('handles Razorpay modal cancellation without marking order paid', async () => {
    const user = userEvent.setup();
    seedCartItem();

    vi.mocked(orderService.createOrder).mockResolvedValue(MOCK_ORDER);
    vi.mocked(orderService.createRazorpayOrder).mockResolvedValue({
      razorpayOrder: {
        razorpayOrderId: 'order_rzp_123',
        amountPaise: 33900,
        currency: 'INR',
        receipt: 'SC-1001',
        status: 'created',
        mode: 'TEST',
        keyId: 'rzp_test_12345',
      },
      order: MOCK_ORDER,
    });
    vi.spyOn(razorpayHelper, 'loadRazorpayCheckoutScript').mockResolvedValue(true);
    window.Razorpay = class {
      constructor(private opts: razorpayHelper.RazorpayCheckoutOptions) {}
      open() {
        this.opts.modal?.ondismiss?.();
      }
      on() {}
    } as unknown as typeof window.Razorpay;

    renderAppRoute('/checkout');

    await waitFor(() => {
      expect(screen.getByText('Server Verified')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/phone number/i), '9876543210');
    await user.type(
      screen.getByLabelText(/delivery address/i),
      'Flat 402, Indiranagar, Bengaluru 560038',
    );
    await user.click(screen.getByRole('button', { name: /pay ₹339/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/closed before completion/i);
    });
    expect(orderService.verifyRazorpayPayment).not.toHaveBeenCalled();
  });

  it('handles missing Razorpay public key gracefully without pretending payment succeeded', async () => {
    const user = userEvent.setup();
    seedCartItem();

    vi.mocked(orderService.createOrder).mockResolvedValue(MOCK_ORDER);
    vi.mocked(orderService.createRazorpayOrder).mockResolvedValue({
      razorpayOrder: {
        razorpayOrderId: 'order_rzp_123',
        amountPaise: 33900,
        currency: 'INR',
        receipt: 'SC-1001',
        status: 'created',
        mode: 'TEST',
        keyId: null,
      },
      order: MOCK_ORDER,
    });

    renderAppRoute('/checkout');

    await waitFor(() => {
      expect(screen.getByText('Server Verified')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/phone number/i), '9876543210');
    await user.type(
      screen.getByLabelText(/delivery address/i),
      'Flat 402, Indiranagar, Bengaluru 560038',
    );
    await user.click(screen.getByRole('button', { name: /pay ₹339/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/not configured/i);
    });
    expect(orderService.verifyRazorpayPayment).not.toHaveBeenCalled();
  });

  it('renders order history and order details from backend endpoints', async () => {
    vi.mocked(orderService.getOrders).mockResolvedValue([
      {
        ...MOCK_ORDER,
        status: 'In Kitchen',
        payment: { ...MOCK_ORDER.payment, status: 'Paid (Test Mode)', verifiedByBackend: true },
      },
    ]);
    vi.mocked(orderService.getOrderById).mockResolvedValue({
      ...MOCK_ORDER,
      status: 'In Kitchen',
      payment: { ...MOCK_ORDER.payment, status: 'Paid (Test Mode)', verifiedByBackend: true },
    });

    const { unmount } = renderAppRoute('/orders');
    await waitFor(() => {
      expect(screen.getByText('SC-1001')).toBeInTheDocument();
      expect(screen.getByText('In Kitchen')).toBeInTheDocument();
    });
    unmount();

    renderAppRoute('/orders/ord-1');
    await waitFor(() => {
      expect(screen.getByText('Order Item Snapshots')).toBeInTheDocument();
      expect(screen.getByText('1x Margherita Classica')).toBeInTheDocument();
    });
  });
});
