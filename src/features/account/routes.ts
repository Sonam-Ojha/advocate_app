import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/** Links to account screens of the More stack (Phase 16: the account deletion request; Phase 19: the account screen with its devices). */
const href = (path: string) => path as Href;

export function accountRoutes(role: AppRole) {
  return {
    home: href(`/${role}/settings`),
    deletion: href(`/${role}/settings/delete-account`),
    profile: href(`/${role}/settings/profile`),
    devices: href(`/${role}/settings/sign-in`),
    notificationSettings: href(`/${role}/settings/notification-settings`),
  };
}
