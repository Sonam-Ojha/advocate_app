import type { Href } from 'expo-router';

/** "Accept an invitation" (Phase 18, #186 / #196) in the client's More stack. Routes only from here. */
export const clientInvitationRoutes = {
  /** `token` prefills the link; `verify` opens the email verification step (after an invited registration matched by email). */
  accept: (token?: string, verify = false): Href => {
    const query = [token ? `token=${encodeURIComponent(token)}` : null, verify ? 'verify=email' : null].filter(Boolean).join('&');
    return `/client/settings/invitation${query ? `?${query}` : ''}` as Href;
  },
};
