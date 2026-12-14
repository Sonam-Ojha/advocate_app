import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/** Link to the moderation appeals screen (Phase 16): an advocate's or client's own appeals, in the More stack. */
const href = (path: string) => path as Href;

export function appealRoutes(role: AppRole) {
  return {
    home: href(`/${role}/settings/appeals`),
  };
}
