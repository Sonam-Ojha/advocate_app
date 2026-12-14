import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/** The feature board (Phase 18) in the More stack of advocates and clients. */
export function featureBoardRoutes(role: AppRole) {
  return { home: `/${role}/settings/feature-board` as Href };
}
