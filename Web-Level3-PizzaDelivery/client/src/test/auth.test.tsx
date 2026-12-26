import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../components/common/ProtectedRoute';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ToastProvider } from '../contexts/ToastContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { authService } from '../services/authService';
import type { SafeUserDTO } from '../types/api';

vi.mock('../services/authService', () => ({
  authService: {
    getMe: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}));

const MOCK_USER: SafeUserDTO = {
  id: 'user-1',
  email: 'aarav@example.in',
  fullName: 'Aarav Mehta',
  role: 'customer',
  isEmailVerified: true,
  permissions: ['orders:read_own', 'orders:create', 'profile:manage_own'],
};

function renderWithProviders(initialEntry: string) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/orders"
                element={
                  <ProtectedRoute>
                    <div>Protected Orders Content</div>
                  </ProtectedRoute>
                }
              />
              <Route path="/" element={<div>Landing Home</div>} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('Authentication & Protected Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.getMe).mockRejectedValue({ status: 401, message: 'Unauthorized' });
  });

  it('redirects unauthenticated users from protected routes to /login', async () => {
    renderWithProviders('/orders');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    });
    expect(screen.queryByText('Protected Orders Content')).not.toBeInTheDocument();
  });

  it('allows authenticated users to access protected routes after /auth/me restoration', async () => {
    vi.mocked(authService.getMe).mockResolvedValue({
      success: true,
      user: MOCK_USER,
      sessionId: 'sess-1',
    });

    renderWithProviders('/orders');

    await waitFor(() => {
      expect(screen.getByText('Protected Orders Content')).toBeInTheDocument();
    });
  });

  it('validates login form and displays backend errors on failed sign-in', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.login).mockRejectedValue({
      status: 401,
      message: 'Invalid email or password.',
    });

    renderWithProviders('/login');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);

    await user.type(screen.getByLabelText(/email address/i), 'aarav@example.in');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
    });
  });

  it('submits registration with strict backend fields only and shows verification prompt', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.register).mockResolvedValue({
      success: true,
      message: 'Verification email sent.',
    });

    renderWithProviders('/register');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Mehta');
    await user.type(screen.getByLabelText(/email address/i), 'aarav@example.in');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass123!');
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass123!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(authService.register).toHaveBeenCalledWith({
        fullName: 'Aarav Mehta',
        email: 'aarav@example.in',
        password: 'StrongPass123!',
      });
      expect(screen.getByText('Account created')).toBeInTheDocument();
    });
  });
});
