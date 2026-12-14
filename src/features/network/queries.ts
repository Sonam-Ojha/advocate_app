/**
 * Advocate network and case referral hooks (Phase 13). Contract: docs/NETWORK_AND_FINANCE.md.
 * The network is account-level (not practice data): everything lives under ['network', …].
 * A referral can be linked to a case, so its writes also refresh ['practice'] (the case timeline).
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dashboardKeys } from '@/features/dashboard/queries';
import { appendFile } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { queryString, type ListParams } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type {
  AdvocateCard,
  AdvocateDetail,
  AdvocateSearchParams,
  Connection,
  ConnectionBox,
  ConnectionCounts,
  NetworkOverview,
  NetworkProfileInput,
  OwnNetworkProfile,
  Referral,
  ReferralBox,
  ReferralDashboard,
  ReferralDetail,
  ReferralFile,
  ReferralInput,
  ReferralStatus,
} from './types';

export const networkKeys = {
  all: ['network'] as const,
  overview: ['network', 'overview'] as const,
  profile: ['network', 'profile'] as const,
  search: (params: ListParams) => ['network', 'advocates', params] as const,
  advocate: (uuid: string) => ['network', 'advocate', uuid] as const,
  connections: (box: ConnectionBox, page: number) => ['network', 'connections', box, page] as const,
  referrals: (params: ListParams) => ['network', 'referrals', params] as const,
  referral: (uuid: string) => ['network', 'referral', uuid] as const,
};

function useInvalidateNetwork(withPractice = false) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: networkKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ...(withPractice ? [queryClient.invalidateQueries({ queryKey: ['practice'] })] : []),
    ]);
}

export function useNetworkOverview(enabled = true) {
  return useQuery({ queryKey: networkKeys.overview, queryFn: () => apiRequest<NetworkOverview>('/network'), enabled, retry: false });
}

/**
 * Path of an advocate's protected profile photo, or null when they have none (then nothing is
 * requested). The version makes a changed photo a new image for `useProtectedImage`.
 */
export function photoPath(advocate: Pick<AdvocateCard, 'uuid' | 'has_photo' | 'photo_version'> | null | undefined): string | null {
  if (!advocate?.has_photo) return null;
  return `/network/advocates/${advocate.uuid}/photo${advocate.photo_version ? `?v=${encodeURIComponent(advocate.photo_version)}` : ''}`;
}

// ── Own profile ───────────────────────────────────────────────────────────

export function useOwnNetworkProfile() {
  return useQuery({ queryKey: networkKeys.profile, queryFn: () => apiRequest<OwnNetworkProfile>('/network/profile'), retry: false });
}

export function useSaveNetworkProfile() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateNetwork();
  return useMutation({
    mutationFn: (input: NetworkProfileInput) => apiRequest<OwnNetworkProfile>('/network/profile', { method: 'PATCH', body: input }),
    onSuccess: (profile) => {
      queryClient.setQueryData(networkKeys.profile, profile);
      return invalidate();
    },
  });
}

export function useProfilePhoto() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateNetwork();
  const done = (profile: OwnNetworkProfile) => {
    queryClient.setQueryData(networkKeys.profile, profile);
    return invalidate();
  };
  const upload = useMutation({
    mutationFn: (photo: PickedFile) => {
      const form = new FormData();
      appendFile(form, 'photo', photo);
      return apiRequest<OwnNetworkProfile>('/network/profile/photo', { method: 'POST', body: form });
    },
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => apiRequest<OwnNetworkProfile>('/network/profile/photo', { method: 'DELETE' }),
    onSuccess: done,
  });
  return { upload, remove };
}

// ── Directory ─────────────────────────────────────────────────────────────

export function useAdvocateSearch(params: AdvocateSearchParams, enabled = true) {
  const { verified, connected, ...rest } = params;
  const list: ListParams = { ...rest, verified: verified ? 1 : undefined, connected: connected ? 1 : undefined };
  return useQuery({
    queryKey: networkKeys.search(list),
    queryFn: () => apiRequest<Paginated<AdvocateCard>>(`/network/advocates${queryString(list)}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}

export function useAdvocate(uuid: string) {
  return useQuery({
    queryKey: networkKeys.advocate(uuid),
    queryFn: () => apiRequest<AdvocateDetail>(`/network/advocates/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  });
}

// ── Connections ───────────────────────────────────────────────────────────

export type ConnectionPage = Paginated<Connection> & { counts: ConnectionCounts };

export function useConnections(box: ConnectionBox, page: number, enabled = true) {
  return useQuery({
    queryKey: networkKeys.connections(box, page),
    queryFn: () => apiRequest<ConnectionPage>(`/network/connections${queryString({ box, page })}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}

export function useConnectionActions() {
  const invalidate = useInvalidateNetwork();
  const request = useMutation({
    mutationFn: (input: { advocate: string; message?: string | null }) => apiRequest<Connection>('/network/connections', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
  const accept = useMutation({
    mutationFn: (uuid: string) => apiRequest<Connection>(`/network/connections/${uuid}/accept`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  const reject = useMutation({
    mutationFn: (uuid: string) => apiRequest<Connection>(`/network/connections/${uuid}/reject`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  /** Withdraws a request that was sent, or removes a connection. */
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/network/connections/${uuid}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
  return { request, accept, reject, remove };
}

// ── Referrals ─────────────────────────────────────────────────────────────

export type ReferralPage = Paginated<Referral> & { dashboard: ReferralDashboard };

export function useReferrals(params: { box: ReferralBox; status?: ReferralStatus | ''; page?: number }) {
  const clean: ListParams = { box: params.box, status: params.status, page: params.page };
  return useQuery({
    queryKey: networkKeys.referrals(clean),
    queryFn: () => apiRequest<ReferralPage>(`/referrals${queryString(clean)}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useReferral(uuid: string) {
  return useQuery({
    queryKey: networkKeys.referral(uuid),
    queryFn: () => apiRequest<ReferralDetail>(`/referrals/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  });
}

/** The referral as multipart data: uploads go with it, so nothing is shared before consent is recorded. */
export function referralForm(input: ReferralInput, files: PickedFile[]): FormData {
  const form = new FormData();
  form.append('advocate', input.advocate);
  form.append('title', input.title);
  form.append('case_type', input.case_type);
  form.append('description', input.description);
  form.append('consent_confirmed', input.consent_confirmed ? '1' : '0');
  if (input.case_reference) form.append('case_reference', input.case_reference);
  if (input.court) form.append('court', input.court);
  if (input.consent_note) form.append('consent_note', input.consent_note);
  if (input.case) form.append('case', input.case);
  for (const document of input.documents ?? []) form.append('documents[]', document);
  for (const file of files) appendFile(form, 'files[]', file);
  return form;
}

export function useSendReferral() {
  const invalidate = useInvalidateNetwork(true);
  return useMutation({
    mutationFn: ({ input, files }: { input: ReferralInput; files: PickedFile[] }) =>
      apiRequest<ReferralDetail>('/referrals', { method: 'POST', body: referralForm(input, files) }),
    onSuccess: invalidate,
  });
}

export function useReferralActions(uuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateNetwork(true);
  const done = (referral: ReferralDetail) => {
    queryClient.setQueryData(networkKeys.referral(uuid), referral);
    return invalidate();
  };
  const post = (action: string) => (note?: string | null) =>
    apiRequest<ReferralDetail>(`/referrals/${uuid}/${action}`, { method: 'POST', body: note ? { note } : {} });
  const accept = useMutation({ mutationFn: post('accept'), onSuccess: done });
  const reject = useMutation({ mutationFn: post('reject'), onSuccess: done });
  const withdraw = useMutation({ mutationFn: () => post('withdraw')(), onSuccess: done });
  const complete = useMutation({ mutationFn: () => post('complete')(), onSuccess: done });
  const addFile = useMutation({
    mutationFn: (file: PickedFile) => {
      const form = new FormData();
      appendFile(form, 'file', file);
      return apiRequest<ReferralFile>(`/referrals/${uuid}/files`, { method: 'POST', body: form });
    },
    onSuccess: invalidate,
  });
  const removeFile = useMutation({
    mutationFn: (file: string) => apiRequest<null>(`/referrals/${uuid}/files/${file}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
  return { accept, reject, withdraw, complete, addFile, removeFile };
}
