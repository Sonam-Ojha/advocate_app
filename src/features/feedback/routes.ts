import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/** Links to the feedback / feature request screens (Phase 16), in the More stack of advocates and clients. */
const href = (path: string) => path as Href;

export function feedbackRoutes(role: AppRole) {
  const base = `/${role}/settings/feedback`;
  return {
    home: href(base),
    new: href(`${base}/new`),
    item: (uuid: string) => href(`${base}/${uuid}`),
  };
}
