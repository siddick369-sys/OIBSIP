import { apiRequest } from './apiClient';
import type { SafeUserDTO } from '../types/api';

export interface AuthResponse {
  success: boolean;
  user: SafeUserDTO;
  sessionId: string;
}

export interface MessageResponse {
  success: boolean;
  message: string;
}

export const authService = {
  register(payload: { fullName: string; email: string; password: string }) {
    return apiRequest<MessageResponse & { verificationToken?: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return apiRequest<MessageResponse>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  logoutAll() {
    return apiRequest<MessageResponse>('/auth/logout-all', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  getMe(signal?: AbortSignal) {
    return apiRequest<AuthResponse>('/auth/me', {
      method: 'GET',
      signal,
    });
  },

  verifyEmail(token: string) {
    return apiRequest<{ success: boolean; verified: boolean; message?: string }>(
      '/auth/verify-email',
      {
        method: 'POST',
        body: JSON.stringify({ token }),
      },
    );
  },

  resendVerification(email: string) {
    return apiRequest<MessageResponse>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  forgotPassword(email: string) {
    return apiRequest<MessageResponse>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  resetPassword(token: string, newPassword: string) {
    return apiRequest<MessageResponse>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return apiRequest<MessageResponse>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
};
