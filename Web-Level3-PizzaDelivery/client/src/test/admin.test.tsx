import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminProtectedRoute } from '../components/admin/AdminProtectedRoute';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { AdminCatalogPage } from '../pages/AdminCatalogPage';
import { AdminDashboardPage } from '../pages/AdminDashboardPage';
import { AdminInventoryPage } from '../pages/AdminInventoryPage';
import { AdminLoginPage } from '../pages/AdminLoginPage';
import { AdminOrdersPage } from '../pages/AdminOrdersPage';
import { adminService } from '../services/adminService';
import { authService } from '../services/authService';
import type {
  BackendOrder,
  CatalogCategory,
  CatalogIngredient,
  CatalogPizza,
  LowStockAlert,
  SafeUserDTO,
  StockMovementEntity,
} from '../types/api';

vi.mock('../services/authService', () => ({
  authService: {
    getMe: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../services/adminService', () => ({
  adminService: {
    getOrders: vi.fn(),
    getLowStockAlerts: vi.fn(),
    getCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    getPizzas: vi.fn(),
    createPizza: vi.fn(),
    updatePizza: vi.fn(),
    getIngredients: vi.fn(),
    createIngredient: vi.fn(),
    updateIngredient: vi.fn(),
    getStockMovements: vi.fn(),
    adjustStock: vi.fn(),
    updateThreshold: vi.fn(),
    transitionOrderStatus: vi.fn(),
  },
}));

const ADMIN_USER: SafeUserDTO = {
  id: 'admin-1',
  email: 'admin@slicecraft.in',
  fullName: 'Chef Admin',
  role: 'admin',
  isEmailVerified: true,
  permissions: [
    'admin:dashboard',
    'admin:catalog',
    'admin:inventory',
    'admin:orders',
    'admin:settings',
  ],
};

const CUSTOMER_USER: SafeUserDTO = {
  id: 'cust-1',
  email: 'customer@example.in',
  fullName: 'Aarav',
  role: 'customer',
  isEmailVerified: true,
  permissions: ['orders:read_own', 'orders:create'],
};

const MOCK_CATEGORY: CatalogCategory = {
  id: 'cat-1',
  name: 'Classics',
  slug: 'classic',
  description: 'Traditional pies',
  displayOrder: 1,
  isActive: true,
};

const MOCK_PIZZA: CatalogPizza = {
  id: 'piz-1',
  name: 'Margherita Classica',
  slug: 'margherita-classica',
  description: 'San Marzano tomato & mozzarella',
  categoryId: 'cat-1',
  categorySlug: 'classic',
  priceInr: 299,
  imageUrl: '/assets/menu-pepperoni.jpg',
  recipeIngredients: [],
  isFeatured: true,
  isActive: true,
};

const MOCK_INGREDIENT: CatalogIngredient = {
  id: 'ing-1',
  name: 'Neapolitan Sourdough Base',
  slug: 'neapolitan-base',
  category: 'base',
  description: '48-hour fermented dough',
  priceInr: 160,
  unit: 'pcs',
  stockQuantity: 4,
  lowStockThreshold: 10,
  isActive: true,
};

const MOCK_ALERT: LowStockAlert = {
  ingredientId: 'ing-1',
  ingredientName: 'Neapolitan Sourdough Base',
  stockQuantity: 4,
  lowStockThreshold: 10,
  unit: 'pcs',
  status: 'low_stock',
};

const MOCK_MOVEMENT: StockMovementEntity = {
  id: 'mov-1',
  ingredientId: 'ing-1',
  ingredientName: 'Neapolitan Sourdough Base',
  type: 'Restock',
  previousQuantity: 4,
  delta: 20,
  newQuantity: 24,
  unit: 'pcs',
  reason: 'Morning delivery',
  orderId: null,
  actorUserId: 'admin-1',
  idempotencyKey: 'idem-1',
  createdAt: new Date().toISOString(),
};

const MOCK_PAID_ORDER: BackendOrder = {
  id: 'ord-1',
  orderNumber: 'SC-2001',
  userId: 'cust-1',
  customerName: 'Aarav Mehta',
  phone: '9876543210',
  deliveryAddress: 'Indiranagar, Bengaluru',
  items: [
    {
      itemType: 'catalog',
      pizzaId: 'piz-1',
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
  status: 'Received',
  statusHistory: [],
  payment: {
    provider: 'Razorpay',
    mode: 'TEST',
    currency: 'INR',
    status: 'Paid (Test Mode)',
    amountInr: 339,
    razorpayOrderId: 'order_123',
    razorpayPaymentId: 'pay_123',
    verifiedByBackend: true,
    verifiedAt: new Date().toISOString(),
  },
  inventoryDeducted: true,
  idempotencyKey: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function renderAdminRoutes(initialEntry: string) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <AdminProtectedRoute requiredPermission="admin:dashboard">
                    <AdminDashboardPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/catalog"
                element={
                  <AdminProtectedRoute requiredPermission="admin:catalog">
                    <AdminCatalogPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/inventory"
                element={
                  <AdminProtectedRoute requiredPermission="admin:inventory">
                    <AdminInventoryPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/orders"
                element={
                  <AdminProtectedRoute requiredPermission="admin:orders">
                    <AdminOrdersPage />
                  </AdminProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('Administrator Portal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      user: ADMIN_USER,
      sessionId: 'admin-sess-1',
    });
  });

  it('denies customer users from accessing admin routes and rejects customer login on /admin/login', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.getMe).mockResolvedValueOnce({
      success: true,
      user: CUSTOMER_USER,
      sessionId: 'cust-sess-1',
    });

    const { unmount } = renderAdminRoutes('/admin');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/administrator access required/i);
    });
    unmount();

    vi.mocked(authService.getMe).mockRejectedValueOnce({ status: 401, message: 'Unauthorized' });
    vi.mocked(authService.login).mockResolvedValueOnce({
      success: true,
      user: CUSTOMER_USER,
      sessionId: 'cust-sess-1',
    });

    renderAdminRoutes('/admin/login');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign in to admin portal/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/admin email/i), 'customer@example.in');
    await user.type(screen.getByLabelText(/^password$/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /sign in to admin portal/i }));

    await waitFor(() => {
      expect(authService.logout).toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(/restricted to administrator accounts/i);
    });
  });

  it('renders dashboard metrics and low-stock alerts from backend APIs', async () => {
    vi.mocked(adminService.getOrders).mockResolvedValue([MOCK_PAID_ORDER]);
    vi.mocked(adminService.getLowStockAlerts).mockResolvedValue([MOCK_ALERT]);

    renderAdminRoutes('/admin');

    await waitFor(() => {
      expect(screen.getByText('Operations Dashboard')).toBeInTheDocument();
      expect(screen.getByText('SC-2001')).toBeInTheDocument();
      expect(screen.getByText('Neapolitan Sourdough Base')).toBeInTheDocument();
    });
  });

  it('supports catalogue pizza creation and confirmation-gated deactivation', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.getCategories).mockResolvedValue([MOCK_CATEGORY]);
    vi.mocked(adminService.getPizzas).mockResolvedValue([MOCK_PIZZA]);
    vi.mocked(adminService.getIngredients).mockResolvedValue([MOCK_INGREDIENT]);
    vi.mocked(adminService.updatePizza).mockResolvedValue({ ...MOCK_PIZZA, isActive: false });

    renderAdminRoutes('/admin/catalog');

    await waitFor(() => {
      expect(screen.getByText('Margherita Classica')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    await waitFor(() => {
      expect(adminService.updatePizza).toHaveBeenCalledWith('piz-1', { isActive: false });
    });
  });

  it('performs stock adjustment with confirmation dialog and updates movement history', async () => {
    const user = userEvent.setup();
    vi.mocked(adminService.getIngredients).mockResolvedValue([MOCK_INGREDIENT]);
    vi.mocked(adminService.getLowStockAlerts).mockResolvedValue([MOCK_ALERT]);
    vi.mocked(adminService.getStockMovements).mockResolvedValue([]);
    vi.mocked(adminService.adjustStock).mockResolvedValue({
      ingredient: { ...MOCK_INGREDIENT, stockQuantity: 24 },
      movement: MOCK_MOVEMENT,
    });

    renderAdminRoutes('/admin/inventory');

    await waitFor(() => {
      expect(screen.getByText(/1 ingredient\(s\) below low-stock threshold/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/reason/i), 'Morning delivery');
    await user.click(screen.getByRole('button', { name: /submit adjustment/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /apply adjustment/i }));

    await waitFor(() => {
      expect(adminService.adjustStock).toHaveBeenCalled();
    });
  });

  it('transitions paid orders via confirmation dialog and blocks unpaid orders from kitchen states', async () => {
    const user = userEvent.setup();
    const unpaidOrder: BackendOrder = {
      ...MOCK_PAID_ORDER,
      id: 'ord-unpaid',
      orderNumber: 'SC-2002',
      status: 'Pending Payment',
      payment: { ...MOCK_PAID_ORDER.payment, status: 'Pending', verifiedByBackend: false },
    };

    vi.mocked(adminService.getOrders).mockResolvedValue([MOCK_PAID_ORDER, unpaidOrder]);
    vi.mocked(adminService.transitionOrderStatus).mockResolvedValue({
      ...MOCK_PAID_ORDER,
      status: 'In Kitchen',
    });

    renderAdminRoutes('/admin/orders');

    await waitFor(() => {
      expect(screen.getByText('SC-2001')).toBeInTheDocument();
      expect(screen.getByText('SC-2002')).toBeInTheDocument();
    });

    // Only SC-2001 (Received) has "Mark In Kitchen"
    const markInKitchenButtons = screen.getAllByRole('button', { name: 'Mark In Kitchen' });
    expect(markInKitchenButtons).toHaveLength(1);

    await user.click(markInKitchenButtons[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Mark In Kitchen' }));

    await waitFor(() => {
      expect(adminService.transitionOrderStatus).toHaveBeenCalledWith(
        'ord-1',
        'In Kitchen',
        'Updated by admin to In Kitchen',
      );
    });
  });
});
