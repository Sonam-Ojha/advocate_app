import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/** Links to the announcements screen (Phase 16), in the More stack of advocates and clients. */
const href = (path: string) => path as Href;

export function announcementRoutes(role: AppRole) {
  return {
    home: href(`/${role}/settings/announcements`),
  };
}
