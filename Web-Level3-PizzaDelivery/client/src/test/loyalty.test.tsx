import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../components/common/ProtectedRoute';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { LoyaltyPage } from '../pages/LoyaltyPage';
import { authService } from '../services/authService';
import { loyaltyService } from '../services/loyaltyService';

vi.mock('../services/authService', () => ({
  authService: { getMe: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}));

vi.mock('../services/loyaltyService', () => ({
  loyaltyService: {
    getSummary: vi.fn(),
    getRewards: vi.fn(),
    getTransactions: vi.fn(),
  },
}));

function renderLoyaltyRoute(initialPath = '/loyalty') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route
                path="/loyalty"
                element={
                  <ProtectedRoute>
                    <LoyaltyPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/login" element={<div>Login Page</div>} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('P11 Loyalty Program (LoyaltyPage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      sessionId: 'sess-1',
      user: {
        id: 'cust-1',
        email: 'customer@example.com',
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

  it('renders backend loyalty balance, informational rewards, and paginated transaction history without fake redeem buttons', async () => {
    vi.mocked(loyaltyService.getSummary).mockResolvedValue({
      balancePoints: 120,
      lifetimeEarnedPoints: 146,
      lifetimeReversedPoints: 26,
      rewardsCount: 2,
      policy: {
        pointsPerUnit: 1,
        inrPerUnit: 10,
        minOrderSubtotalInr: 10,
        redemptionSupported: false,
      },
    });
    vi.mocked(loyaltyService.getRewards).mockResolvedValue({
      balancePoints: 120,
      redemptionSupported: false,
      rewards: [
        {
          id: 'rew-1',
          code: 'garlic-breadsticks',
          title: 'Herb Garlic Breadsticks',
          description: 'Complimentary garlic breadsticks.',
          pointsRequired: 100,
          eligible: true,
          pointsNeeded: 0,
        },
        {
          id: 'rew-2',
          code: 'margherita-classic',
          title: 'Margherita Classica Tier',
          description: 'Complimentary Margherita pizza voucher.',
          pointsRequired: 250,
          eligible: false,
          pointsNeeded: 130,
        },
      ],
    });
    vi.mocked(loyaltyService.getTransactions)
      .mockResolvedValueOnce({
        transactions: [
          {
            id: 'tx-1',
            type: 'EARN',
            points: 146,
            orderId: 'ord-1',
            orderNumber: 'SC-20261223-0001',
            description: 'Earned 146 pts from paid order SC-20261223-0001',
            createdAt: '2026-12-23T10:00:00.000Z',
          },
          {
            id: 'tx-2',
            type: 'REVERSAL',
            points: -26,
            orderId: 'ord-2',
            orderNumber: 'SC-20261223-0002',
            description: 'Reversed 26 pts for cancelled order SC-20261223-0002',
            createdAt: '2026-12-23T11:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 10, total: 12, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        transactions: [
          {
            id: 'tx-3',
            type: 'EARN',
            points: 26,
            orderId: 'ord-3',
            orderNumber: 'SC-20261223-0003',
            description: 'Earned 26 pts from paid order SC-20261223-0003',
            createdAt: '2026-12-22T10:00:00.000Z',
          },
        ],
        pagination: { page: 2, limit: 10, total: 12, totalPages: 2 },
      });

    renderLoyaltyRoute();

    expect(await screen.findByTestId('loyalty-balance-points')).toHaveTextContent('120 pts');
    expect(screen.getByText('146 pts')).toBeInTheDocument();
    expect(screen.getByText('26 pts')).toBeInTheDocument();
    expect(screen.getByText(/Online checkout redemption is not enabled yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /redeem/i })).not.toBeInTheDocument();

    expect(screen.getByText('Herb Garlic Breadsticks')).toBeInTheDocument();
    expect(screen.getByText('Eligible')).toBeInTheDocument();
    expect(screen.getByText('Margherita Classica Tier')).toBeInTheDocument();
    expect(screen.getByText('130 pts away')).toBeInTheDocument();

    expect(screen.getByText('+146 pts')).toBeInTheDocument();
    expect(screen.getByText('-26 pts')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('+26 pts')).toBeInTheDocument();
  });

  it('renders empty transaction state when customer has zero points activity', async () => {
    vi.mocked(loyaltyService.getSummary).mockResolvedValue({
      balancePoints: 0,
      lifetimeEarnedPoints: 0,
      lifetimeReversedPoints: 0,
      rewardsCount: 1,
      policy: {
        pointsPerUnit: 1,
        inrPerUnit: 10,
        minOrderSubtotalInr: 10,
        redemptionSupported: false,
      },
    });
    vi.mocked(loyaltyService.getRewards).mockResolvedValue({
      balancePoints: 0,
      redemptionSupported: false,
      rewards: [],
    });
    vi.mocked(loyaltyService.getTransactions).mockResolvedValue({
      transactions: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });

    renderLoyaltyRoute();

    expect(await screen.findByTestId('loyalty-balance-points')).toHaveTextContent('0 pts');
    expect(screen.getByText('No points activity yet')).toBeInTheDocument();
    expect(screen.getByText('No rewards configured')).toBeInTheDocument();
  });

  it('renders error state and supports retry when loyalty API fails', async () => {
    vi.mocked(loyaltyService.getSummary)
      .mockRejectedValueOnce(new Error('Loyalty service temporarily unavailable'))
      .mockResolvedValueOnce({
        balancePoints: 40,
        lifetimeEarnedPoints: 40,
        lifetimeReversedPoints: 0,
        rewardsCount: 0,
        policy: {
          pointsPerUnit: 1,
          inrPerUnit: 10,
          minOrderSubtotalInr: 10,
          redemptionSupported: false,
        },
      });
    vi.mocked(loyaltyService.getRewards).mockResolvedValue({
      balancePoints: 40,
      redemptionSupported: false,
      rewards: [],
    });
    vi.mocked(loyaltyService.getTransactions).mockResolvedValue({
      transactions: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });

    renderLoyaltyRoute();

    expect(await screen.findByText('Could not load loyalty rewards')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByTestId('loyalty-balance-points')).toHaveTextContent('40 pts');
  });

  it('redirects unauthenticated users to /login instead of rendering loyalty data', async () => {
    vi.mocked(authService.getMe).mockRejectedValue(new Error('Unauthorized'));

    renderLoyaltyRoute();

    expect(await screen.findByText('Login Page')).toBeInTheDocument();
    expect(loyaltyService.getSummary).not.toHaveBeenCalled();
  });
});
