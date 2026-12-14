import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import type { AuthUser } from '@/features/auth/types';

import { notificationHref, pushAvailable, registerPushToken } from './push';

/**
 * After sign-in (or a restored session): registers this device for push and
 * opens the hearing or case of a tapped notification. A no-op where push is
 * not available (web, simulators, no EAS project id).
 */
export function usePushNotifications(user: AuthUser | null) {
  const uuid = user?.uuid;
  const role: 'advocate' | 'client' | null = user ? (user.roles.includes('advocate') ? 'advocate' : user.roles.includes('client') ? 'client' : null) : null;

  useEffect(() => {
    if (!uuid || !role) return;
    void registerPushToken();
  }, [uuid, role]);

  useEffect(() => {
    if (!uuid || !role || !pushAvailable()) return;
    let cancelled = false;
    const open = (data: Record<string, unknown> | undefined) => {
      const href = notificationHref(data, role);
      if (href) router.push(href);
    };
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => open(response.notification.request.content.data));
    // A tap that started the app.
    void Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        if (!cancelled && last) open(last.notification.request.content.data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [uuid, role]);
}
