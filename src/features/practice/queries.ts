/** Practice data hooks (Phase 05). Same endpoints and query keys as the web copy (frontend/src/features/practice/queries.ts). */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardKeys } from '@/features/dashboard/queries';
import { apiRequest } from '@/lib/api/client';

import type {
  CaseActivity,
  CaseDetail,
  CaseInput,
  CaseNote,
  ClientCase,
  ClientCaseDetail,
  ClientDetail,
  ClientInput,
  Invitation,
  InvitationPreview,
  NoteVisibility,
  Paginated,
} from './types';

export type ListParams = Record<string, string | number | undefined>;

/** `?a=1&b=x` from the non-empty params. */
export function queryString(params: ListParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const practiceKeys = {
  all: ['practice'] as const,
  clients: (params: ListParams) => ['practice', 'clients', params] as const,
  client: (uuid: string) => ['practice', 'client', uuid] as const,
  cases: (params: ListParams) => ['practice', 'cases', params] as const,
  case: (uuid: string) => ['practice', 'case', uuid] as const,
  notes: (uuid: string) => ['practice', 'case', uuid, 'notes'] as const,
  timeline: (uuid: string) => ['practice', 'case', uuid, 'timeline'] as const,
  myCases: (params: ListParams) => ['practice', 'my-cases', params] as const,
  myCase: (uuid: string) => ['practice', 'my-case', uuid] as const,
  invitation: (token: string) => ['practice', 'invitation', token] as const,
}

/** After any write: refresh lists, details and the dashboards (their counts change). */
function useInvalidatePractice() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: practiceKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
}

// ── Clients ───────────────────────────────────────────────────────────────

export function useClients(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: practiceKeys.clients(params),
    queryFn: () => apiRequest<Paginated<ClientDetail['client']>>(`/clients${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useClient(uuid: string) {
  return useQuery({
    queryKey: practiceKeys.client(uuid),
    queryFn: () => apiRequest<ClientDetail>(`/clients/${uuid}`),
    enabled: uuid !== '',
  });
}

export function useSaveClient(uuid?: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: (input: ClientInput) =>
      apiRequest<ClientDetail>(uuid ? `/clients/${uuid}` : '/clients', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

export function useClientArchive(uuid: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: (archive: boolean) => apiRequest<ClientDetail>(`/clients/${uuid}/${archive ? 'archive' : 'restore'}`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  });
}

export function useInviteClient(uuid: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: () => apiRequest<{ invitation: Invitation; link: string }>(`/clients/${uuid}/invitation`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  });
}

export function useRevokeInvitation(uuid: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: () => apiRequest<null>(`/clients/${uuid}/invitation`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });
}

// ── Cases ─────────────────────────────────────────────────────────────────

export function useCases(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: practiceKeys.cases(params),
    queryFn: () => apiRequest<Paginated<CaseDetail['case']>>(`/cases${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCase(uuid: string) {
  return useQuery({
    queryKey: practiceKeys.case(uuid),
    queryFn: () => apiRequest<CaseDetail>(`/cases/${uuid}`),
    enabled: uuid !== '',
  });
}

export function useSaveCase(uuid?: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: (input: Partial<CaseInput>) =>
      apiRequest<CaseDetail>(uuid ? `/cases/${uuid}` : '/cases', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

export function useCaseArchive(uuid: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: (archive: boolean) => apiRequest<CaseDetail>(`/cases/${uuid}/${archive ? 'archive' : 'restore'}`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  });
}

export function useCaseNotes(uuid: string, page: number) {
  return useQuery({
    queryKey: [...practiceKeys.notes(uuid), page],
    queryFn: () => apiRequest<Paginated<CaseNote>>(`/cases/${uuid}/notes${queryString({ page, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  });
}

export function useNoteMutations(caseUuid: string) {
  const invalidate = useInvalidatePractice();
  const create = useMutation({
    mutationFn: (input: { body: string; visibility: NoteVisibility }) =>
      apiRequest<CaseNote>(`/cases/${caseUuid}/notes`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
  const update = useMutation({
    mutationFn: ({ uuid, ...input }: { uuid: string; body?: string; visibility?: NoteVisibility }) =>
      apiRequest<CaseNote>(`/cases/${caseUuid}/notes/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidate(),
  });
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/cases/${caseUuid}/notes/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });
  return { create, update, remove };
}

export function useCaseTimeline(uuid: string, page: number) {
  return useQuery({
    queryKey: [...practiceKeys.timeline(uuid), page],
    queryFn: () => apiRequest<Paginated<CaseActivity>>(`/cases/${uuid}/timeline${queryString({ page, per_page: 20 })}`),
    placeholderData: keepPreviousData,
  });
}

export function useAddTimelineEvent(caseUuid: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: (input: { title: string; description: string | null; occurred_on: string; client_visible: boolean }) =>
      apiRequest<CaseActivity>(`/cases/${caseUuid}/timeline`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

// ── Client portal ─────────────────────────────────────────────────────────

export function useMyCases(params: ListParams) {
  return useQuery({
    queryKey: practiceKeys.myCases(params),
    queryFn: () => apiRequest<Paginated<ClientCase>>(`/my/cases${queryString(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useMyCase(uuid: string) {
  return useQuery({ queryKey: practiceKeys.myCase(uuid), queryFn: () => apiRequest<ClientCaseDetail>(`/my/cases/${uuid}`) });
}

export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: practiceKeys.invitation(token),
    queryFn: () => apiRequest<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
    retry: false,
  });
}

export function useAcceptInvitation(token: string) {
  const invalidate = useInvalidatePractice();
  return useMutation({
    mutationFn: () =>
      apiRequest<{ client_name: string; cases_count: number }>(`/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  });
}
