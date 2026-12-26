import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authService } from '../services/authService';
import type { SafeUserDTO } from '../types/api';

interface AuthContextValue {
  user: SafeUserDTO | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: { email: string; password: string }) => Promise<SafeUserDTO>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ message: string; verificationToken?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<SafeUserDTO | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUserDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async (signal?: AbortSignal): Promise<SafeUserDTO | null> => {
    try {
      const res = await authService.getMe(signal);
      setUser(res.user);
      return res.user;
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return null;
      }
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    (async () => {
      try {
        const res = await authService.getMe(controller.signal);
        if (active) setUser(res.user);
      } catch {
        if (active && !controller.signal.aborted) {
          setUser(null);
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const login = useCallback(async (payload: { email: string; password: string }) => {
    const res = await authService.login(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: { fullName: string; email: string; password: string }) => {
      return authService.register(payload);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
