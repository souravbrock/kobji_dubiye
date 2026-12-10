import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthTokenResponse, AuthUserSummary } from '@kobji/shared';
import { fetchMe, logoutSession, refreshSession } from '../lib/auth-api';

interface AuthState {
  user: AuthUserSummary | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  setSession: (tokens: AuthTokenResponse) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
const STORAGE_KEY = 'kobji_auth_session_v1';

function readStoredSession(): {
  accessToken: string;
  refreshToken: string;
  user: AuthUserSummary;
} | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as {
          accessToken: string;
          refreshToken: string;
          user: AuthUserSummary;
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeStoredSession(
  value: { accessToken: string; refreshToken: string; user: AuthUserSummary } | null,
): void {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      if (value) {
        globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      } else {
        globalThis.localStorage.removeItem(STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getHomeRouteForUser(user: AuthUserSummary): string {
  if (user.status !== 'APPROVED') {
    return '/status';
  }
  switch (user.role) {
    case 'CUSTOMER':
      return '/(customer)';
    case 'VENDOR':
      return '/(vendor)';
    case 'DELIVERY_AGENT':
      return '/(delivery)';
    case 'ADMIN':
      return '/(admin)';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      const stored = readStoredSession();
      if (!stored) {
        if (active) setIsLoading(false);
        return;
      }
      try {
        const freshUser = await fetchMe(stored.accessToken);
        if (!active) return;
        setUser(freshUser);
        setAccessToken(stored.accessToken);
        setRefreshToken(stored.refreshToken);
        writeStoredSession({
          accessToken: stored.accessToken,
          refreshToken: stored.refreshToken,
          user: freshUser,
        });
      } catch {
        try {
          const refreshed = await refreshSession(stored.refreshToken);
          if (!active) return;
          setUser(refreshed.user);
          setAccessToken(refreshed.accessToken);
          setRefreshToken(refreshed.refreshToken);
          writeStoredSession({
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken,
            user: refreshed.user,
          });
        } catch {
          if (!active) return;
          setUser(null);
          setAccessToken(null);
          setRefreshToken(null);
          writeStoredSession(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const setSession = useCallback((tokens: AuthTokenResponse) => {
    setUser(tokens.user);
    setAccessToken(tokens.accessToken);
    setRefreshToken(tokens.refreshToken);
    writeStoredSession({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: tokens.user,
    });
  }, []);

  const logout = useCallback(async () => {
    if (refreshToken) {
      try {
        await logoutSession(refreshToken);
      } catch {
        // Ignore network errors on logout
      }
    }
    setUser(null);
    setAccessToken(null);
    setRefreshToken(null);
    writeStoredSession(null);
  }, [refreshToken]);

  const refreshUser = useCallback(async () => {
    if (!accessToken || !refreshToken) return;
    const fresh = await fetchMe(accessToken);
    setUser(fresh);
    writeStoredSession({ accessToken, refreshToken, user: fresh });
  }, [accessToken, refreshToken]);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, refreshToken, isLoading, setSession, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
