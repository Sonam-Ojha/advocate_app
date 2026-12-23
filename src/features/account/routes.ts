import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/**
 * Links to account screens (Phase 16: the account deletion request; Phase 19: the account screen with its devices). They are in
 * the More stack, except the profile: its own hidden tab, opened from the side menu (2026-12-23).
 */
const href = (path: string) => path as Href;

export function accountRoutes(role: AppRole) {
  return {
    home: href(`/${role}/settings`),
    deletion: href(`/${role}/settings/delete-account`),
    profile: href(`/${role}/profile`),
    devices: href(`/${role}/settings/sign-in`),
    notificationSettings: href(`/${role}/settings/notification-settings`),
  };
}
