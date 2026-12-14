import type { Href } from 'expo-router';

/**
 * Links to the fees and finance screens (Phase 13). They live in the
 * advocate's Settings tab (a stack); the client's read-only screens are the
 * "Fees" tab. Built in one place: typed routes list dynamic routes only in
 * their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

function withQuery(path: string, params: Record<string, string | undefined>): Href {
  const search = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
  return href(search ? `${path}?${search}` : path);
}

const BASE = '/advocate/settings/finance';

export const financeRoutes = {
  home: href(BASE),
  fees: href(`${BASE}/fees`),
  /** New fee; `client` (and a `case` of that client) are preselected when given. */
  newFee: (options: { client?: string; case?: string } = {}) => withQuery(`${BASE}/fees/new`, options),
  fee: (uuid: string) => href(`${BASE}/fees/${uuid}`),
  editFee: (uuid: string) => href(`${BASE}/fees/${uuid}/edit`),
  payments: href(`${BASE}/payments`),
  /** Record a payment for an invoice (`fee`) or an advance for a client (`client`). */
  newPayment: (options: { fee?: string; client?: string } = {}) => withQuery(`${BASE}/payments/new`, options),
  payment: (uuid: string) => href(`${BASE}/payments/${uuid}`),
  entries: href(`${BASE}/entries`),
  newEntry: (direction?: 'income' | 'expense') => withQuery(`${BASE}/entries/new`, { direction }),
  entry: (uuid: string) => href(`${BASE}/entries/${uuid}`),
  editEntry: (uuid: string) => href(`${BASE}/entries/${uuid}/edit`),
  categories: href(`${BASE}/categories`),
  reports: href(`${BASE}/reports`),
  outstanding: href(`${BASE}/outstanding`),
  settings: href(`${BASE}/settings`),
  /** Client portal (read-only). */
  myFees: href('/client/fees'),
  myFee: (uuid: string) => href(`/client/fees/${uuid}`),
};
