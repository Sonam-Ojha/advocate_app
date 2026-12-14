import type { Href } from 'expo-router';

import type { ConnectionBox, ReferralBox } from './types';

/**
 * Links to the advocate network and referral screens (Phase 13). They live in
 * the advocate's Settings tab (a stack). Built in one place: typed routes list
 * dynamic routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

function withQuery(path: string, params: Record<string, string | undefined>): Href {
  const search = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
  return href(search ? `${path}?${search}` : path);
}

const BASE = '/advocate/settings/network';

export const networkRoutes = {
  home: href(BASE),
  find: href(`${BASE}/find`),
  advocate: (uuid: string) => href(`${BASE}/advocates/${uuid}`),
  /** Connections, optionally opened on the requests received or sent. */
  connections: (box?: ConnectionBox) => withQuery(`${BASE}/connections`, { box: box && box !== 'connections' ? box : undefined }),
  profile: href(`${BASE}/profile`),
  referrals: (box?: ReferralBox) => withQuery(`${BASE}/referrals`, { box: box && box !== 'received' ? box : undefined }),
  referral: (uuid: string) => href(`${BASE}/referrals/${uuid}`),
  /** New referral, optionally for an advocate and / or from one of the advocate's own cases. */
  newReferral: (options: { advocate?: string; case?: string } = {}) => withQuery(`${BASE}/referrals/new`, options),
};
