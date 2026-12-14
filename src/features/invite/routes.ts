import type { Href } from 'expo-router';

import type { AppRole } from '@/features/shell/routes';

/** Links to "Invite and earn" (Phase 17 platform referrals), in the More stack of advocates and clients. */
const href = (path: string) => path as Href;

export function referralRoutes(role: AppRole) {
  const base = `/${role}/settings/invite`;
  return {
    home: href(base),
    /** `view=rewards` opens the rewards list. */
    view: (view: 'invites' | 'rewards') => href(`${base}?view=${view}`),
  };
}
