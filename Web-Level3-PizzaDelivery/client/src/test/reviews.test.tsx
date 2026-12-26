import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminProtectedRoute } from '../components/admin/AdminProtectedRoute';
import { PizzaReviewsSection } from '../components/customer/PizzaReviewsSection';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { AdminReviewsPage } from '../pages/AdminReviewsPage';
import { authService } from '../services/authService';
import { reviewService } from '../services/reviewService';

vi.mock('../services/authService', () => ({
  authService: { getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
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

function renderPizzaReviews() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <PizzaReviewsSection pizzaId="pizza-1" pizzaName="Margherita Classica" />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

function renderAdminReviews() {
  return render(
    <MemoryRouter initialEntries={['/admin/reviews']}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route
                path="/admin/reviews"
                element={
                  <AdminProtectedRoute requiredPermission="admin:orders">
                    <AdminReviewsPage />
                  </AdminProtectedRoute>
                }
              />
              <Route path="/admin/login" element={<div>Admin Login</div>} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('P12 Customer Reviews & Ratings (Frontend)', () => {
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

  it('renders approved reviews, average rating, empty state, and API error + retry', async () => {
    vi.mocked(reviewService.getEligibility).mockResolvedValue({
      eligibleOrders: [],
      existingReviews: [],
    });

    vi.mocked(reviewService.getPublicPizzaReviews)
      .mockRejectedValueOnce(new Error('Reviews temporarily unavailable'))
      .mockResolvedValueOnce({
        summary: {
          averageRating: 4.5,
          reviewCount: 2,
          ratingBreakdown: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 1 },
        },
        reviews: [
          {
            id: 'rev-1',
            pizzaId: 'pizza-1',
            authorName: 'Diya',
            rating: 5,
            comment: 'Wood-fired perfection!',
            createdAt: '2026-12-20T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 5, total: 2, totalPages: 1 },
      });

    renderPizzaReviews();

    expect(await screen.findByText('Could not load reviews')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByTestId('pizza-average-rating')).toHaveTextContent('4.5');
    expect(screen.getByText('2 reviews')).toBeInTheDocument();
    expect(screen.getByText('Diya')).toBeInTheDocument();
    expect(screen.getByText('Wood-fired perfection!')).toBeInTheDocument();
    expect(await screen.findByTestId('review-ineligible-message')).toBeInTheDocument();
  });

  it('submits eligible review with double-submit protection and preserves input on error', async () => {
    vi.mocked(reviewService.getPublicPizzaReviews).mockResolvedValue({
      summary: {
        averageRating: 0,
        reviewCount: 0,
        ratingBreakdown: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      },
      reviews: [],
      pagination: { page: 1, limit: 5, total: 0, totalPages: 0 },
    });

    vi.mocked(reviewService.getEligibility)
      .mockResolvedValueOnce({
        eligibleOrders: [
          {
            orderId: 'ord-1',
            orderNumber: 'SC-20261226-0001',
            deliveredAt: '2026-12-26T08:00:00.000Z',
          },
        ],
        existingReviews: [],
      })
      .mockResolvedValueOnce({
        eligibleOrders: [],
        existingReviews: [
          {
            id: 'rev-new',
            pizzaId: 'pizza-1',
            orderId: 'ord-1',
            orderNumber: 'SC-20261226-0001',
            rating: 4,
            comment: 'Great basil aroma',
            status: 'Pending',
            moderationNote: '',
            moderatedAt: null,
            createdAt: '2026-12-26T09:00:00.000Z',
            updatedAt: '2026-12-26T09:00:00.000Z',
          },
        ],
      });

    let rejectFirst!: (err: Error) => void;
    vi.mocked(reviewService.createReview)
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValueOnce({
        id: 'rev-new',
        pizzaId: 'pizza-1',
        orderId: 'ord-1',
        orderNumber: 'SC-20261226-0001',
        rating: 4,
        comment: 'Great basil aroma',
        status: 'Pending',
        moderationNote: '',
        moderatedAt: null,
        createdAt: '2026-12-26T09:00:00.000Z',
        updatedAt: '2026-12-26T09:00:00.000Z',
      });

    renderPizzaReviews();

    expect(await screen.findByText('No approved reviews yet')).toBeInTheDocument();
    expect(await screen.findByText('Write a Review')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 stars' }));
    const textarea = screen.getByPlaceholderText(/share what you liked/i);
    fireEvent.change(textarea, { target: { value: 'Great basil aroma' } });

    const submitBtn = screen.getByRole('button', { name: /submit review/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn); // Double-click while pending
    expect(reviewService.createReview).toHaveBeenCalledTimes(1);

    rejectFirst(new Error('Network timeout'));
    expect(await screen.findByText('Network timeout')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Great basil aroma')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /submit review/i }));
    expect(await screen.findByText('Pending Moderation')).toBeInTheDocument();
  });

  it('allows customer to edit their existing review and enforces admin RBAC + moderation on /admin/reviews', async () => {
    vi.mocked(reviewService.getPublicPizzaReviews).mockResolvedValue({
      summary: {
        averageRating: 5,
        reviewCount: 1,
        ratingBreakdown: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 1 },
      },
      reviews: [],
      pagination: { page: 1, limit: 5, total: 0, totalPages: 0 },
    });
    vi.mocked(reviewService.getEligibility)
      .mockResolvedValueOnce({
        eligibleOrders: [],
        existingReviews: [
          {
            id: 'rev-own',
            pizzaId: 'pizza-1',
            orderId: 'ord-1',
            orderNumber: 'SC-20261226-0001',
            rating: 5,
            comment: 'Original comment',
            status: 'Approved',
            moderationNote: '',
            moderatedAt: '2026-12-26T09:00:00.000Z',
            createdAt: '2026-12-26T08:00:00.000Z',
            updatedAt: '2026-12-26T09:00:00.000Z',
          },
        ],
      })
      .mockResolvedValueOnce({
        eligibleOrders: [],
        existingReviews: [
          {
            id: 'rev-own',
            pizzaId: 'pizza-1',
            orderId: 'ord-1',
            orderNumber: 'SC-20261226-0001',
            rating: 4,
            comment: 'Edited comment',
            status: 'Pending',
            moderationNote: '',
            moderatedAt: null,
            createdAt: '2026-12-26T08:00:00.000Z',
            updatedAt: '2026-12-26T09:05:00.000Z',
          },
        ],
      });
    vi.mocked(reviewService.updateOwnReview).mockResolvedValue({
      id: 'rev-own',
      pizzaId: 'pizza-1',
      orderId: 'ord-1',
      orderNumber: 'SC-20261226-0001',
      rating: 4,
      comment: 'Edited comment',
      status: 'Pending',
      moderationNote: '',
      moderatedAt: null,
      createdAt: '2026-12-26T08:00:00.000Z',
      updatedAt: '2026-12-26T09:05:00.000Z',
    });

    const firstRender = renderPizzaReviews();
    expect(await screen.findByText('Approved')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    fireEvent.change(screen.getByLabelText('Edit review comment'), {
      target: { value: 'Edited comment' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText('Pending Moderation')).toBeInTheDocument();
    firstRender.unmount();

    // Customer denied on /admin/reviews
    const deniedRender = renderAdminReviews();
    expect(await screen.findByText('Administrator Access Required')).toBeInTheDocument();
    deniedRender.unmount();

    // Admin can moderate reviews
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
      reviews: [
        {
          id: 'rev-pending-1',
          pizzaId: 'pizza-1',
          pizzaName: 'Margherita Classica',
          authorName: 'Aarav',
          orderId: 'ord-1',
          orderNumber: 'SC-20261226-0001',
          rating: 5,
          comment: 'Delicious!',
          status: 'Pending',
          moderationNote: '',
          moderatedBy: null,
          moderatedAt: null,
          createdAt: '2026-12-26T08:00:00.000Z',
          updatedAt: '2026-12-26T08:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    vi.mocked(reviewService.moderateAdminReview).mockResolvedValue({
      id: 'rev-pending-1',
      pizzaId: 'pizza-1',
      pizzaName: 'Margherita Classica',
      authorName: 'Aarav',
      orderId: 'ord-1',
      orderNumber: 'SC-20261226-0001',
      rating: 5,
      comment: 'Delicious!',
      status: 'Approved',
      moderationNote: 'Looks good',
      moderatedBy: 'admin-1',
      moderatedAt: '2026-12-26T09:10:00.000Z',
      createdAt: '2026-12-26T08:00:00.000Z',
      updatedAt: '2026-12-26T09:10:00.000Z',
    });

    renderAdminReviews();
    expect(await screen.findByRole('heading', { name: 'Review Moderation' })).toBeInTheDocument();
    expect(await screen.findByText('Margherita Classica')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/moderation note for margherita classica/i), {
      target: { value: 'Looks good' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(reviewService.moderateAdminReview).toHaveBeenCalledWith('rev-pending-1', {
      status: 'Approved',
      moderationNote: 'Looks good',
    });
  });
});
