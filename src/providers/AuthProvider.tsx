'use client';

import { takeBoot } from '@/lib/bootFetch';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { inSameLanguage, useI18n } from '@/i18n/I18nProvider';
import { demoFetch } from '@/lib/demoTransport';

export interface AuthContextType {
  user: AuthUser | null;
  authLoading: boolean;
  logout: (options?: { reason?: 'password-changed' }) => Promise<void>;
  refreshUser: () => Promise<void>;
  fetchWithAuth: (url: string, options?: RequestInit) => Promise<Response>;
}

export interface AuthUser {
  username: string;
  role: 'admin' | 'viewer';
  allowedTabs?: string[];
  allowedWidgets?: string[];
  isAnonymous?: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const fetchUser = useCallback(async () => {
    try {
      const res = await (takeBoot('/api/auth/me') ?? fetch('/api/auth/me', { cache: 'no-store' }));
      const data = await res.json() as { user: AuthUser | null };
      setUser(data.user);
    } catch (e) {
      console.error("Session check failed:", e);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    await fetchUser();
  }, [fetchUser]);

  const logout = async (options?: { reason?: 'password-changed' }) => {
    const destination = options?.reason === 'password-changed'
      ? '/login?reason=password-changed'
      : '/login';

    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error("Logout failed:", e);
    } finally {
      // A full reload intentionally clears every in-memory auth and SSE state.
      window.location.assign(inSameLanguage(destination));
    }
  };

  const fetchWithAuth = useCallback(async (url: string, options: RequestInit = {}) => {
    try {
      const res = await demoFetch(url, options);
      if (res.status === 401 || res.status === 403) {
        alert(t("Accès refusé. Session administrateur requise."));
        // A full reload prevents protected provider state surviving the redirect.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
        throw new Error('Unauthorized');
      }
      return res;
    } catch (err) {
      console.error("Authenticated request failed:", err);
      throw err;
    }
  }, [t]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  return (
    <AuthContext.Provider value={{ user, authLoading, logout, refreshUser, fetchWithAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
