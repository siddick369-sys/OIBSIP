import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuCatalogSection } from '../components/customer/MenuCatalogSection';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { PizzaBuilderPage } from '../pages/PizzaBuilderPage';
import { authService } from '../services/authService';
import { catalogService } from '../services/catalogService';
import { orderService } from '../services/orderService';
import type { CatalogCategory, CatalogIngredient, CatalogPizza } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: { getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}));

vi.mock('../services/catalogService', () => ({
  catalogService: {
    getCategories: vi.fn(),
    getPizzas: vi.fn(),
    getIngredients: vi.fn(),
  },
}));

vi.mock('../services/orderService', () => ({
  orderService: {
    quoteCart: vi.fn(),
  },
}));

const CATEGORIES: CatalogCategory[] = [
  { id: 'c1', name: 'Classics', slug: 'classic', description: '', displayOrder: 1, isActive: true },
  { id: 'c2', name: 'Vegetarian', slug: 'veg', description: '', displayOrder: 2, isActive: true },
];

const PIZZAS: CatalogPizza[] = [
  {
    id: 'p1',
    name: 'Margherita Classica',
    slug: 'margherita',
    description: 'San Marzano tomato and mozzarella.',
    categoryId: 'c1',
    categorySlug: 'classic',
    priceInr: 299,
    imageUrl: '/assets/menu-pepperoni.jpg',
    recipeIngredients: [],
    isFeatured: true,
    isActive: true,
  },
  {
    id: 'p2',
    name: 'Farmhouse Garden',
    slug: 'farmhouse',
    description: 'Bell peppers and mushrooms.',
    categoryId: 'c2',
    categorySlug: 'veg',
    priceInr: 399,
    imageUrl: '/assets/menu-pepperoni.jpg',
    recipeIngredients: [],
    isFeatured: false,
    isActive: true,
  },
];

const INGREDIENTS: CatalogIngredient[] = [
  ...[1, 2, 3, 4, 5].map((n) => ({
    id: `base-${n}`,
    name: `Base ${n}`,
    slug: `base-${n}`,
    category: 'base' as const,
    description: 'Artisan dough',
    priceInr: 150 + n * 10,
    unit: 'pcs' as const,
    stockQuantity: 10,
    lowStockThreshold: 2,
    isActive: true,
  })),
  ...[1, 2, 3, 4, 5].map((n) => ({
    id: `sauce-${n}`,
    name: `Sauce ${n}`,
    slug: `sauce-${n}`,
    category: 'sauce' as const,
    description: 'House sauce',
    priceInr: n === 1 ? 0 : 30,
    unit: 'ml' as const,
    stockQuantity: 10,
    lowStockThreshold: 2,
    isActive: true,
  })),
  {
    id: 'cheese-1',
    name: 'Fresh Mozzarella',
    slug: 'mozzarella',
    category: 'cheese',
    description: 'Creamy mozzarella',
    priceInr: 50,
    unit: 'g',
    stockQuantity: 10,
    lowStockThreshold: 2,
    isActive: true,
  },
  {
    id: 'veg-1',
    name: 'Roasted Mushrooms',
    slug: 'mushrooms',
    category: 'vegetable',
    description: 'Earthy mushrooms',
    priceInr: 45,
    unit: 'g',
    stockQuantity: 10,
    lowStockThreshold: 2,
    isActive: true,
  },
];

describe('Catalog & Pizza Builder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(authService.getMe).mockRejectedValue({ status: 401, message: 'Unauthorized' });
  });

  it('loads catalog pizzas, filters by category, and handles error + retry', async () => {
    const user = userEvent.setup();
    vi.mocked(catalogService.getCategories).mockRejectedValueOnce({
      status: 500,
      message: 'Catalog unavailable',
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <MemoryRouter>
              <MenuCatalogSection />
            </MemoryRouter>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Catalog unavailable');
    });

    vi.mocked(catalogService.getCategories).mockResolvedValue(CATEGORIES);
    vi.mocked(catalogService.getPizzas).mockResolvedValue(PIZZAS);

    await user.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText('Margherita Classica')).toBeInTheDocument();
      expect(screen.getByText('Farmhouse Garden')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: 'Vegetarian' }));
    expect(screen.queryByText('Margherita Classica')).not.toBeInTheDocument();
    expect(screen.getByText('Farmhouse Garden')).toBeInTheDocument();
  });

  it('renders 5 bases, 5 sauces, cheese, vegetables and uses backend quote when verified', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      user: {
        id: 'u1',
        email: 'a@b.com',
        fullName: 'Aarav',
        role: 'customer',
        isEmailVerified: true,
        permissions: ['orders:create', 'orders:read_own'],
      },
      sessionId: 's1',
    });
    vi.mocked(catalogService.getIngredients).mockResolvedValue(INGREDIENTS);
    vi.mocked(orderService.quoteCart).mockResolvedValue({
      items: [
        {
          itemType: 'custom',
          pizzaId: null,
          name: 'Custom Craft Pizza',
          description: 'Quoted',
          quantity: 1,
          unitPriceInr: 255,
          lineTotalInr: 255,
          ingredientSnapshots: [],
        },
      ],
      subtotalInr: 255,
      deliveryFeeInr: 40,
      totalInr: 295,
      currency: 'INR',
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <MemoryRouter initialEntries={['/builder']}>
              <Routes>
                <Route path="/builder" element={<PizzaBuilderPage />} />
                <Route path="/checkout" element={<div>Checkout Route</div>} />
              </Routes>
            </MemoryRouter>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Base 1')).toBeInTheDocument();
      expect(screen.getByText('Base 5')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(orderService.quoteCart).toHaveBeenCalled();
      expect(screen.getAllByText('Backend Quote').length).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: /continue to sauce/i }));
    expect(screen.getByText('Sauce 1')).toBeInTheDocument();
    expect(screen.getByText('Sauce 5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add custom pizza to cart/i }));
    expect(screen.getByText('Checkout Route')).toBeInTheDocument();
  });
});
