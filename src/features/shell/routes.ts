import type { Href } from 'expo-router';

import type { AuthUser } from '@/features/auth/types';

/**
 * Links to the app frame screens (Phase 14): the "More" tab (the former Settings stack, same
 * `/…/settings` paths), notifications and the text size setting.
 */
const href = (path: string) => path as Href;

export type AppRole = 'advocate' | 'client';

export function roleOf(user: Pick<AuthUser, 'roles'> | null | undefined): AppRole | null {
  if (!user) return null;
  if (user.roles.includes('advocate')) return 'advocate';
  if (user.roles.includes('client')) return 'client';
  return null;
}

export function shellRoutes(role: AppRole) {
  return {
    home: href(`/${role}`),
    more: href(`/${role}/settings`),
    notifications: href(`/${role}/settings/notifications`),
    display: href(`/${role}/settings/display`),
    /** Phase 15 (D13). */
    help: href(`/${role}/settings/help`),
    /** Phase 15 (D7): the biometric app lock. */
    security: href(`/${role}/settings/security`),
  };
}

/** Top-level screens of each role (the floating AI button shows only there, never over a form). */
export const ROOT_PATHS: Record<AppRole, string[]> = {
  advocate: ['/advocate', '/advocate/cases', '/advocate/clients', '/advocate/chat', '/advocate/settings', '/advocate/hearings', '/advocate/documents'],
  client: ['/client', '/client/cases', '/client/chat', '/client/fees', '/client/settings', '/client/documents'],
};
