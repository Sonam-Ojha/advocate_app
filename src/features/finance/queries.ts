/**
 * Client fees, income and expenses hooks (Phase 13). Contract: docs/NETWORK_AND_FINANCE.md.
 * Practice data lives under ['practice', 'finance'] (a practice switch clears it); the
 * client's read-only copies under ['my-fees'].
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dashboardKeys } from '@/features/dashboard/queries';
import { appendFile } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { queryString, type ListParams } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import { periodParams } from './format';
import type {
  ClientPayment,
  CustomCategory,
  EntryFile,
  EntryInput,
  EntryListParams,
  Fee,
  FeeDetail,
  FeeInput,
  FeeListParams,
  FinanceCategories,
  FinanceDashboard,
  FinanceDirection,
  FinanceEntry,
  FinanceReport,
  FinanceSettings,
  FinanceSettingsInput,
  MyFee,
  MyFeeDetail,
  MyFeeSummary,
  MyPayment,
  OutstandingReport,
  PaymentInput,
  PaymentListParams,
  PeriodParams,
} from './types';

export const financeKeys = {
  all: ['practice', 'finance'] as const,
  dashboard: (params: ListParams) => ['practice', 'finance', 'dashboard', params] as const,
  report: (params: ListParams) => ['practice', 'finance', 'report', params] as const,
  outstanding: (owing: boolean) => ['practice', 'finance', 'outstanding', owing] as const,
  fees: (params: ListParams) => ['practice', 'finance', 'fees', params] as const,
  fee: (uuid: string) => ['practice', 'finance', 'fee', uuid] as const,
  payments: (params: ListParams) => ['practice', 'finance', 'payments', params] as const,
  payment: (uuid: string) => ['practice', 'finance', 'payment', uuid] as const,
  categories: ['practice', 'finance', 'categories'] as const,
  entries: (params: ListParams) => ['practice', 'finance', 'entries', params] as const,
  entry: (uuid: string) => ['practice', 'finance', 'entry', uuid] as const,
  settings: ['practice', 'finance', 'settings'] as const,
};

export const myFeeKeys = {
  all: ['my-fees'] as const,
  list: (page: number) => ['my-fees', 'list', page] as const,
  detail: (uuid: string) => ['my-fees', 'detail', uuid] as const,
  payments: (page: number) => ['my-fees', 'payments', page] as const,
};

/** After any write: finance lists, the case and client screens that show money, and the dashboards. */
function useInvalidateFinance() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: ['practice'] }), queryClient.invalidateQueries({ queryKey: dashboardKeys.all })]);
}

// ── Dashboard and reports ─────────────────────────────────────────────────

export function useFinanceDashboard(period: PeriodParams) {
  const params = periodParams(period);
  return useQuery({
    queryKey: financeKeys.dashboard(params),
    queryFn: () => apiRequest<FinanceDashboard>(`/finance/dashboard${queryString(params)}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useFinanceReport(period: PeriodParams, enabled = true) {
  const params = periodParams(period);
  return useQuery({
    queryKey: financeKeys.report(params),
    queryFn: () => apiRequest<FinanceReport>(`/finance/report${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}

export function useOutstanding(owing: boolean) {
  return useQuery({
    queryKey: financeKeys.outstanding(owing),
    queryFn: () => apiRequest<OutstandingReport>(`/finance/outstanding${queryString({ owing: owing ? 1 : undefined })}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** Path of the report export (opened through `openProtectedFile`; never a public link). */
export function exportPath(format: 'pdf' | 'xlsx', period: PeriodParams): string {
  return `/finance/export${queryString({ format, ...periodParams(period) })}`;
}

// ── Fees ──────────────────────────────────────────────────────────────────

export type FeePage = Paginated<Fee> & { can_manage: boolean };

export function useFees(params: FeeListParams, enabled = true) {
  const clean = params as ListParams;
  return useQuery({
    queryKey: financeKeys.fees(clean),
    queryFn: () => apiRequest<FeePage>(`/finance/fees${queryString(clean)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}

export function useFee(uuid: string) {
  return useQuery({
    queryKey: financeKeys.fee(uuid),
    queryFn: () => apiRequest<FeeDetail>(`/finance/fees/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  });
}

export function useSaveFee(uuid?: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (input: FeeInput) => apiRequest<FeeDetail>(uuid ? `/finance/fees/${uuid}` : '/finance/fees', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

export type FeeAction =
  | { action: 'issue'; number?: string }
  | { action: 'cancel'; reason: string }
  | { action: 'apply-advance' }
  | { action: 'remind' };

/** Issue, cancel, apply the client's advance or send a reminder; the server answers with the fee as it is now. */
export function useFeeAction(uuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: ({ action, ...body }: FeeAction) => apiRequest<FeeDetail>(`/finance/fees/${uuid}/${action}`, { method: 'POST', body }),
    onSuccess: (data) => {
      queryClient.setQueryData(financeKeys.fee(uuid), data);
      return invalidate();
    },
  });
}

/** Deletes a draft (the server refuses anything else). */
export function useDeleteFee(uuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: () => apiRequest<null>(`/finance/fees/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: financeKeys.fee(uuid) });
      return invalidate();
    },
  });
}

// ── Payments ──────────────────────────────────────────────────────────────

export type PaymentPage = Paginated<ClientPayment> & { can_manage: boolean };

export function usePayments(params: PaymentListParams) {
  const clean = params as ListParams;
  return useQuery({
    queryKey: financeKeys.payments(clean),
    queryFn: () => apiRequest<PaymentPage>(`/finance/payments${queryString(clean)}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function usePayment(uuid: string) {
  return useQuery({
    queryKey: financeKeys.payment(uuid),
    queryFn: () => apiRequest<ClientPayment>(`/finance/payments/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  });
}

/**
 * Records a payment. The caller keeps one `request_id` for the whole attempt:
 * sending it again (a retry after a lost answer, a second tap) returns the
 * first payment instead of recording another.
 */
export function useRecordPayment() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (input: PaymentInput) => apiRequest<ClientPayment>('/finance/payments', { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

export function useVoidPayment(uuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (reason: string) => apiRequest<ClientPayment>(`/finance/payments/${uuid}/void`, { method: 'POST', body: { reason } }),
    onSuccess: (data) => {
      queryClient.setQueryData(financeKeys.payment(uuid), data);
      return invalidate();
    },
  });
}

// ── Income and expenses ───────────────────────────────────────────────────

export function useFinanceCategories(enabled = true) {
  return useQuery({
    queryKey: financeKeys.categories,
    queryFn: () => apiRequest<FinanceCategories>('/finance/categories'),
    enabled,
    retry: false,
  });
}

export function useCategoryMutations() {
  const invalidate = useInvalidateFinance();
  const add = useMutation({
    mutationFn: (input: { direction: FinanceDirection; name: string }) => apiRequest<CustomCategory>('/finance/categories', { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/finance/categories/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });
  return { add, remove };
}

export type EntryPage = Paginated<FinanceEntry> & { total_minor: number; can_manage: boolean };

export function useEntries(params: EntryListParams) {
  const clean = params as ListParams;
  return useQuery({
    queryKey: financeKeys.entries(clean),
    queryFn: () => apiRequest<EntryPage>(`/finance/entries${queryString(clean)}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useEntry(uuid: string) {
  return useQuery({
    queryKey: financeKeys.entry(uuid),
    queryFn: () => apiRequest<FinanceEntry>(`/finance/entries/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  });
}

/** Multipart body of a new entry with bills (`files[]`); empty values are left out. */
export function entryForm(input: EntryInput, files: PickedFile[]): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value !== null && value !== undefined && value !== '') form.append(key, String(value));
  }
  for (const file of files) appendFile(form, 'files[]', file);
  return form;
}

/** Create (with optional bills) or update an entry. */
export function useSaveEntry(uuid?: string) {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: ({ input, files = [] }: { input: EntryInput; files?: PickedFile[] }) => {
      if (uuid) {
        // The direction is fixed once the entry exists.
        const { direction: _direction, ...changes } = input;
        return apiRequest<FinanceEntry>(`/finance/entries/${uuid}`, { method: 'PATCH', body: changes });
      }
      return apiRequest<FinanceEntry>('/finance/entries', { method: 'POST', body: files.length > 0 ? entryForm(input, files) : input });
    },
    onSuccess: () => invalidate(),
  });
}

export function useDeleteEntry(uuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: () => apiRequest<null>(`/finance/entries/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: financeKeys.entry(uuid) });
      return invalidate();
    },
  });
}

export function useEntryFiles(uuid: string) {
  const invalidate = useInvalidateFinance();
  const add = useMutation({
    mutationFn: (file: PickedFile) => {
      const form = new FormData();
      appendFile(form, 'file', file);
      return apiRequest<EntryFile>(`/finance/entries/${uuid}/files`, { method: 'POST', body: form });
    },
    onSuccess: () => invalidate(),
  });
  const remove = useMutation({
    mutationFn: (file: string) => apiRequest<null>(`/finance/entries/${uuid}/files/${file}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });
  return { add, remove };
}

// ── Settings ──────────────────────────────────────────────────────────────

export function useFinanceSettings() {
  return useQuery({ queryKey: financeKeys.settings, queryFn: () => apiRequest<FinanceSettings>('/finance/settings'), retry: false });
}

export function useSaveFinanceSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FinanceSettingsInput) => apiRequest<FinanceSettings>('/finance/settings', { method: 'PUT', body: input }),
    onSuccess: (data) => {
      queryClient.setQueryData(financeKeys.settings, data);
    },
  });
}

// ── Client portal (read-only) ─────────────────────────────────────────────

export type MyFeePage = Paginated<MyFee> & { summary: MyFeeSummary };

export function useMyFees(page: number) {
  return useQuery({
    queryKey: myFeeKeys.list(page),
    queryFn: () => apiRequest<MyFeePage>(`/my/fees${queryString({ page })}`),
    placeholderData: keepPreviousData,
  });
}

export function useMyFee(uuid: string) {
  return useQuery({ queryKey: myFeeKeys.detail(uuid), queryFn: () => apiRequest<MyFeeDetail>(`/my/fees/${uuid}`), enabled: uuid !== '' });
}

export function useMyPayments(page: number) {
  return useQuery({
    queryKey: myFeeKeys.payments(page),
    queryFn: () => apiRequest<Paginated<MyPayment>>(`/my/payments${queryString({ page })}`),
    placeholderData: keepPreviousData,
  });
}
