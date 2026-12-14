import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { isSupportedLocale } from '@/config/locales';
import { ApiError, setAuthToken, setPracticeUnavailableHandler, setSubscriptionRefusalHandler, setUnauthorizedHandler } from '@/lib/api/client';
import { clearSelectedPractice } from '@/lib/api/practiceSelection';
import { clearSession, loadSession, saveSession } from '@/lib/auth/tokenStorage';
import { disconnectRealtime } from '@/lib/realtime';
import i18n, { setAppLocale } from '@/lib/i18n';

import { refreshSubscription } from '@/features/billing/queries';
import { practicesKey, resetPracticeCaches } from '@/features/chambers/queries';
import { clearOutbox } from '@/features/chat/outbox';
import { unregisterPushToken } from '@/features/notifications/push';
import { usePushNotifications } from '@/features/notifications/usePushNotifications';
import { clearLock } from '@/features/security/biometric';

import { authApi } from './api';
import { AuthContext } from './context';
import type { AuthContextValue, AuthStatus, AuthUser, Role, TokenSession } from './types';

interface AuthProviderProps {
  children: ReactNode;
  /**
   * Tests inject a user (or `null`) to skip restoring a stored token. In the
   * running app this is undefined: the token is read from secure storage and
   * validated with `GET /api/v1/auth/me`.
   */
  initialUser?: AuthUser | null;
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const injected = initialUser !== undefined;
  const [user, setUserState] = useState<AuthUser | null>(initialUser ?? null);
  const [restoring, setRestoring] = useState(!injected);

  const forget = useCallback(async () => {
    // Phase 14: close the real-time connection and drop unsent chat messages (memory only).
    disconnectRealtime();
    clearOutbox();
    setAuthToken(null);
    clearSelectedPractice();
    // Phase 15 (D7): the app lock belongs to the session on this device.
    await clearLock();
    await clearSession();
    setUserState(null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'system' });
  }, [queryClient]);

  // Restore the previous session once at start-up.
  useEffect(() => {
    if (injected) return;
    let cancelled = false;
    void (async () => {
      const stored = await loadSession();
      if (!stored) return;
      try {
        const me = await authApi.me(stored.token);
        if (cancelled) return;
        setAuthToken(stored.token);
        setUserState(me);
      } catch (error) {
        // Revoked or expired token: forget it. Offline: stay signed out for now.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await clearLock();
          await clearSession();
        }
      }
    })().finally(() => {
      if (!cancelled) setRestoring(false);
    });
    return () => {
      cancelled = true;
    };
  }, [injected]);

  // A token revoked elsewhere (e.g. "sign out everywhere") ends this session.
  useEffect(() => {
    setUnauthorizedHandler(() => void forget());
    return () => setUnauthorizedHandler(null);
  }, [forget]);

  // The selected practice was refused (403 practice_unavailable; the API client already cleared it):
  // reload the practice list and start the practice screens again in the default practice.
  useEffect(() => {
    setPracticeUnavailableHandler(() => {
      // After the failing request has settled.
      setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: practicesKey });
        void resetPracticeCaches(queryClient);
      }, 0);
    });
    return () => setPracticeUnavailableHandler(null);
  }, [queryClient]);

  // The server refused a request because of the subscription (402): reload the access state, so the
  // banner and the subscription screens show read-only mode (or the missing feature) straight away.
  useEffect(() => {
    setSubscriptionRefusalHandler(() => {
      // After the failing request has settled.
      setTimeout(() => void refreshSubscription(queryClient), 0);
    });
    return () => setSubscriptionRefusalHandler(null);
  }, [queryClient]);

  // The saved language preference follows the user to every device.
  const userLocale = user?.locale;
  useEffect(() => {
    if (userLocale && isSupportedLocale(userLocale) && i18n.language !== userLocale) {
      void setAppLocale(userLocale);
    }
  }, [userLocale]);

  const signIn = useCallback(async (session: TokenSession) => {
    await saveSession({ token: session.token, expiresAt: session.expires_at });
    setAuthToken(session.token);
    setUserState(session.user);
  }, []);

  const signOut = useCallback(
    async ({ everywhere = false }: { everywhere?: boolean } = {}) => {
      try {
        // While the token still works: stop push messages to this device.
        await unregisterPushToken();
        await (everywhere ? authApi.logoutAll() : authApi.logout());
      } catch {
        // Offline or already revoked: the local session is removed anyway.
      } finally {
        await forget();
      }
    },
    [forget],
  );

  usePushNotifications(user);

  const status: AuthStatus = restoring ? 'loading' : user ? 'authenticated' : 'unauthenticated';

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn,
      signOut,
      setUser: setUserState,
      hasRole: (role: Role | Role[]) => {
        if (!user) return false;
        const wanted = Array.isArray(role) ? role : [role];
        return wanted.some((r) => user.roles.includes(r));
      },
    }),
    [status, user, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
