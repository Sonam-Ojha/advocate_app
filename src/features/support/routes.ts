import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/**
 * Links to the support ticket screens (Phase 16), in the More stack of advocates and clients. Built in one place: typed
 * routes list dynamic routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export function supportRoutes(role: AppRole) {
  const base = `/${role}/settings/support`;
  return {
    home: href(base),
    new: href(`${base}/new`),
    ticket: (uuid: string) => href(`${base}/${uuid}`),
  };
}
