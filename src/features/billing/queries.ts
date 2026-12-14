/**
 * Subscription hooks (Phase 11, Phase 17). Same endpoints as the website; contracts in docs/SUBSCRIPTIONS.md,
 * docs/SUBSCRIPTION_MANAGEMENT.md and docs/BILLING_AND_INVOICES.md. Everything lives under ['billing'].
 *
 * Mobile store billing (D9): the app never starts a checkout, never sends a coupon and never simulates a payment.
 * The only writes are free ones: a free trial, a free plan, cancelling renewal and undoing that.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/context';
import { openProtectedFile } from '@/features/documents/files';
import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type {
  BillingInvoice,
  BillingPayment,
  BillingRefund,
  PaymentResponse,
  PlansResponse,
  SubscriptionAccess,
  SubscriptionResponse,
  SubscriptionStateResponse,
  UsageResponse,
} from './types';

export const billingKeys = {
  all: ['billing'] as const,
  plans: ['billing', 'plans'] as const,
  subscription: ['billing', 'subscription'] as const,
  usage: ['billing', 'usage'] as const,
  payments: (page: number) => ['billing', 'payments', page] as const,
  payment: (uuid: string) => ['billing', 'payment', uuid] as const,
  invoices: (page: number) => ['billing', 'invoices', page] as const,
  refunds: (page: number) => ['billing', 'refunds', page] as const,
};

const fetchSubscription = () => apiRequest<SubscriptionResponse>('/billing/subscription');

/** Reloads the access state now (after a change, or when the server refused a request with 402). */
export function refreshSubscription(queryClient: QueryClient): Promise<unknown> {
  return queryClient.fetchQuery({ queryKey: billingKeys.subscription, queryFn: fetchSubscription, staleTime: 0 }).catch(() => undefined);
}

export function usePlans(enabled = true) {
  return useQuery({ queryKey: billingKeys.plans, queryFn: () => apiRequest<PlansResponse>('/billing/plans'), enabled });
}

/** The advocate's access right now; the subscription screens load it, everything else reads the cached copy. */
export function useSubscription(enabled = true) {
  return useQuery({ queryKey: billingKeys.subscription, queryFn: fetchSubscription, enabled, staleTime: 60_000 });
}

/** Used / limit / remaining per plan limit (counts only). */
export function useUsage() {
  return useQuery({ queryKey: billingKeys.usage, queryFn: () => apiRequest<UsageResponse>('/billing/usage') });
}

/**
 * Access of the signed-in advocate: the latest state from the server, or the
 * copy that came with the session until that has loaded. Reloaded when it is
 * older than a minute and a screen mounts. null for clients.
 */
export function useSubscriptionAccess(): { access: SubscriptionAccess | null; readOnly: boolean } {
  const { user, hasRole } = useAuth();
  const advocate = hasRole('advocate');
  // Only for sessions that carry a subscription state (advocates on a Phase 11 server).
  const live = useSubscription(advocate && user?.subscription !== undefined);
  const access = advocate ? (live.data?.access ?? user?.subscription ?? null) : null;
  return { access, readOnly: access?.mode === 'read_only' };
}

/** After anything that can change access: reload it and what it gates. */
function useRefreshAccess() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      refreshSubscription(queryClient),
      queryClient.invalidateQueries({ queryKey: billingKeys.usage }),
      queryClient.invalidateQueries({ queryKey: billingKeys.plans }),
      queryClient.invalidateQueries({ queryKey: ['ai'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
}

export type SubscriptionAction = 'trial' | 'free_plan' | 'cancel' | 'undo_cancel';

const ACTIONS: Record<SubscriptionAction, { method: 'POST' | 'DELETE'; path: string }> = {
  trial: { method: 'POST', path: '/billing/trial' },
  free_plan: { method: 'POST', path: '/billing/free-plan' },
  cancel: { method: 'POST', path: '/billing/cancel' },
  undo_cancel: { method: 'DELETE', path: '/billing/cancel' },
};

/**
 * The free subscription actions (no payment is involved in any of them). The server answers with the new state, which
 * replaces the cached one at once; then everything access gates is reloaded.
 */
export function useSubscriptionAction() {
  const queryClient = useQueryClient();
  const refresh = useRefreshAccess();
  return useMutation({
    mutationFn: ({ action, plan }: { action: SubscriptionAction; plan?: string }) =>
      apiRequest<SubscriptionStateResponse>(ACTIONS[action].path, { method: ACTIONS[action].method, body: plan ? { plan } : undefined }),
    onSuccess: async (data) => {
      queryClient.setQueryData<SubscriptionResponse>(billingKeys.subscription, (old) =>
        old ? { ...old, access: data.access, subscription: data.subscription } : old,
      );
      await refresh();
    },
  });
}

export function usePayments(page: number) {
  return useQuery({
    queryKey: billingKeys.payments(page),
    queryFn: () => apiRequest<Paginated<BillingPayment>>(`/billing/payments${queryString({ page })}`),
    placeholderData: keepPreviousData,
  });
}

export function usePayment(uuid: string) {
  return useQuery({
    queryKey: billingKeys.payment(uuid),
    queryFn: () => apiRequest<PaymentResponse>(`/billing/payments/${uuid}`),
    enabled: uuid !== '',
  });
}

export function useInvoices(page: number, enabled = true) {
  return useQuery({
    queryKey: billingKeys.invoices(page),
    queryFn: () => apiRequest<Paginated<BillingInvoice>>(`/billing/invoices${queryString({ page })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One invoice with its credit notes (payment detail screen). */
export function useInvoice(uuid: string | null | undefined) {
  return useQuery({
    queryKey: ['billing', 'invoice', uuid ?? ''] as const,
    queryFn: () => apiRequest<BillingInvoice>(`/billing/invoices/${uuid}`),
    enabled: Boolean(uuid),
  });
}

export function useRefunds(page: number, enabled = true) {
  return useQuery({
    queryKey: billingKeys.refunds(page),
    queryFn: () => apiRequest<Paginated<BillingRefund>>(`/billing/refunds${queryString({ page })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Opens the invoice PDF through the protected endpoint (bearer token; never a public link). */
export function useOpenInvoice() {
  return useMutation({
    mutationFn: (invoice: { uuid: string; number: string }) => openProtectedFile(`/billing/invoices/${invoice.uuid}/download`, `${invoice.number}.pdf`),
  });
}

/** Opens a credit note PDF (a succeeded refund) through the protected endpoint. */
export function useOpenCreditNote() {
  return useMutation({
    mutationFn: (refund: { uuid: string; number: string | null }) =>
      openProtectedFile(`/billing/refunds/${refund.uuid}/credit-note`, `${refund.number ?? 'credit-note'}.pdf`),
  });
}

/** Opens the advocate's own data as a JSON file; works in read-only mode too. */
export function useExportData() {
  return useMutation({ mutationFn: () => openProtectedFile('/billing/export', 'practice-export.json') });
}
