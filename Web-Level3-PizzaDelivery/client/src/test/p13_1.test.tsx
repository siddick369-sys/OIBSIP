import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../contexts/AuthContext';
import {
  CartProvider,
  calculateEstimatedDeliveryFeeInr,
  useCart,
} from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { LandingPage } from '../pages/LandingPage';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { authService } from '../services/authService';
import { catalogService } from '../services/catalogService';
import { orderService } from '../services/orderService';
import { reviewService } from '../services/reviewService';
import type { BackendOrder, BackendOrderStatus, CatalogPizza } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: { getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}));

vi.mock('../services/catalogService', () => ({
  catalogService: { getCategories: vi.fn(), getPizzas: vi.fn(), getIngredients: vi.fn() },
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

const SAMPLE_PIZZA: CatalogPizza = {
  id: 'pizza-299',
  name: 'Margherita Classica',
  slug: 'margherita-classica',
  description: 'Wood-fired classic',
  categoryId: 'cat-1',
  categorySlug: 'classics',
  priceInr: 299,
  imageUrl: '',
  recipeIngredients: [],
  isFeatured: true,
  isActive: true,
};

function CartHarness() {
  const {
    items,
    subtotalEstimateInr,
    deliveryFeeEstimateInr,
    totalEstimateInr,
    addCatalogPizza,
    updateQuantity,
    removeItem,
  } = useCart();

  return (
    <div>
      <span data-testid="subtotal">{subtotalEstimateInr}</span>
      <span data-testid="delivery">{deliveryFeeEstimateInr}</span>
      <span data-testid="total">{totalEstimateInr}</span>
      <button type="button" onClick={() => addCatalogPizza(SAMPLE_PIZZA)}>
        Add Pizza
      </button>
      <button
        type="button"
        onClick={() => items[0] && updateQuantity(items[0].id, 1)}
      >
        Inc Qty
      </button>
      <button
        type="button"
        onClick={() => items[0] && updateQuantity(items[0].id, -1)}
      >
        Dec Qty
      </button>
      <button type="button" onClick={() => items[0] && removeItem(items[0].id)}>
        Remove Pizza
      </button>
    </div>
  );
}

function makeOrder(status: BackendOrderStatus, items: BackendOrder['items']): BackendOrder {
  return {
    id: 'ord-p131',
    orderNumber: 'SC-20261226-P131',
    userId: 'cust-1',
    customerName: 'Aarav Mehta',
    phone: '9876543210',
    deliveryAddress: 'Bengaluru',
    items,
    subtotalInr: 500,
    deliveryFeeInr: 0,
    totalInr: 500,
    status,
    statusHistory: [{ status, changedAt: '2026-12-26T10:00:00.000Z', changedBy: 'admin', note: '' }],
    payment: {
      provider: 'Razorpay',
      mode: 'TEST',
      currency: 'INR',
      status: status === 'Pending Payment' ? 'Pending' : 'Paid (Test Mode)',
      amountInr: 500,
      razorpayOrderId: null,
      razorpayPaymentId: null,
      verifiedByBackend: status !== 'Pending Payment',
      verifiedAt: null,
    },
    inventoryDeducted: status !== 'Pending Payment',
    idempotencyKey: null,
    createdAt: '2026-12-26T09:50:00.000Z',
    updatedAt: '2026-12-26T10:00:00.000Z',
  };
}

describe('P13.1 — Cart Delivery Consistency (D1), Skip Link (D2) & Post-Delivery Review Links (D3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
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

  it('D1: computes delivery fee consistently with backend (<499 -> 49, >=499 -> 0, empty -> 0) and updates dynamically', () => {
    expect(calculateEstimatedDeliveryFeeInr(0)).toBe(0);
    expect(calculateEstimatedDeliveryFeeInr(299)).toBe(49);
    expect(calculateEstimatedDeliveryFeeInr(498)).toBe(49);
    expect(calculateEstimatedDeliveryFeeInr(499)).toBe(0);
    expect(calculateEstimatedDeliveryFeeInr(700)).toBe(0);
    expect(calculateEstimatedDeliveryFeeInr(-10)).toBe(0);
    expect(calculateEstimatedDeliveryFeeInr(Number.NaN)).toBe(0);

    render(
      <CartProvider>
        <CartHarness />
      </CartProvider>,
    );

    // Empty cart
    expect(screen.getByTestId('subtotal')).toHaveTextContent('0');
    expect(screen.getByTestId('delivery')).toHaveTextContent('0');
    expect(screen.getByTestId('total')).toHaveTextContent('0');

    // Add 1x 299 -> delivery 49, total 348
    fireEvent.click(screen.getByRole('button', { name: 'Add Pizza' }));
    expect(screen.getByTestId('subtotal')).toHaveTextContent('299');
    expect(screen.getByTestId('delivery')).toHaveTextContent('49');
    expect(screen.getByTestId('total')).toHaveTextContent('348');

    // Increase qty to 2x 299 = 598 -> free delivery (0)
    fireEvent.click(screen.getByRole('button', { name: 'Inc Qty' }));
    expect(screen.getByTestId('subtotal')).toHaveTextContent('598');
    expect(screen.getByTestId('delivery')).toHaveTextContent('0');
    expect(screen.getByTestId('total')).toHaveTextContent('598');

    // Decrease back to 1x -> delivery 49 again
    fireEvent.click(screen.getByRole('button', { name: 'Dec Qty' }));
    expect(screen.getByTestId('delivery')).toHaveTextContent('49');

    // Remove item -> delivery 0
    fireEvent.click(screen.getByRole('button', { name: 'Remove Pizza' }));
    expect(screen.getByTestId('subtotal')).toHaveTextContent('0');
    expect(screen.getByTestId('delivery')).toHaveTextContent('0');
  });

  it('D2: LandingPage exposes a single focusable #main-content target matching AppHeader skip link', async () => {
    vi.mocked(catalogService.getCategories).mockResolvedValue([]);
    vi.mocked(catalogService.getPizzas).mockResolvedValue([]);
    vi.mocked(reviewService.getPizzaSummaries).mockResolvedValue({});

    const { container } = render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <LandingPage />
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    const skipLink = await screen.findByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    const targets = container.querySelectorAll('#main-content');
    expect(targets).toHaveLength(1);
    const main = targets[0] as HTMLElement;
    expect(main.tagName).toBe('MAIN');
    main.focus();
    expect(document.activeElement).toBe(main);
  });

  it('D3: renders Review this pizza links ONLY for Delivered orders and valid catalog items', async () => {
    vi.mocked(orderService.getOrderById).mockResolvedValueOnce(
      makeOrder('Delivered', [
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
        {
          itemType: 'catalog',
          pizzaId: 'pizza-2',
          name: 'Pepperoni Feast',
          description: '',
          quantity: 1,
          unitPriceInr: 399,
          lineTotalInr: 399,
          ingredientSnapshots: [],
        },
        {
          itemType: 'custom',
          pizzaId: null,
          name: 'Custom Crafted Pizza',
          description: 'Custom',
          quantity: 1,
          unitPriceInr: 250,
          lineTotalInr: 250,
          ingredientSnapshots: [],
        },
        {
          itemType: 'catalog',
          pizzaId: 'invalid id!',
          name: 'Invalid Ref Pizza',
          description: '',
          quantity: 1,
          unitPriceInr: 199,
          lineTotalInr: 199,
          ingredientSnapshots: [],
        },
      ]),
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={['/orders/ord-p131']}>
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

    const links = await screen.findAllByRole('link', { name: /review this pizza/i });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/menu/pizza-1');
    expect(links[1]).toHaveAttribute('href', '/menu/pizza-2');
    unmount();

    // Non-delivered order -> zero review links
    vi.mocked(orderService.getOrderById).mockResolvedValueOnce(
      makeOrder('In Kitchen', [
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
      ]),
    );

    render(
      <MemoryRouter initialEntries={['/orders/ord-p131']}>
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

    await screen.findByText('1x Margherita Classica');
    expect(screen.queryByRole('link', { name: /review this pizza/i })).not.toBeInTheDocument();
  });
});
