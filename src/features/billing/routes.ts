import type { Href } from 'expo-router';

/**
 * Links to the subscription screens (Phase 11, Phase 17). They live in the advocate's
 * Settings tab (a stack). Built in one place: typed routes list dynamic
 * routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export type HistoryView = 'payments' | 'invoices' | 'refunds';

export const billingRoutes = {
  home: href('/advocate/settings/subscription'),
  plans: href('/advocate/settings/subscription/plans'),
  usage: href('/advocate/settings/subscription/usage'),
  /** Payments, invoices and refunds; `view` opens one of the lists. */
  history: (view?: Exclude<HistoryView, 'payments'>) => href(`/advocate/settings/subscription/history${view ? `?view=${view}` : ''}`),
  payment: (uuid: string) => href(`/advocate/settings/subscription/payments/${uuid}`),
};
