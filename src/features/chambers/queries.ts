/**
 * Practices, chambers and assignment hooks (Phase 08). Same endpoints as the
 * web copy; contract in docs/CHAMBERS.md. Practice data keys stay under
 * ['practice'], chamber screens under ['chambers'], the practice list under ['practices'].
 */
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';

import { useAuth } from '@/features/auth/context';
import { dashboardKeys } from '@/features/dashboard/queries';
import { queryString, type ListParams } from '@/features/practice/queries';
import type { CaseDetail, ClientDetail } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';
import { clearSelectedPractice, getSelectedPractice, setSelectedPractice, usePracticeSelection } from '@/lib/api/practiceSelection';

import type {
  AuditPage,
  Chamber,
  ChamberDashboard,
  ChamberInput,
  ChamberInvitation,
  ChamberPermission,
  InvitationInput,
  Member,
  MemberActivityPage,
  MyInvitationsData,
  Practice,
  PracticesData,
  RolesData,
} from './types';

export const practicesKey = ['practices'] as const;

export const chamberKeys = {
  all: ['chambers'] as const,
  myInvitations: ['chambers', 'my-invitations'] as const,
  chamber: (uuid: string) => ['chambers', uuid] as const,
  members: (uuid: string) => ['chambers', uuid, 'members'] as const,
  roles: (uuid: string) => ['chambers', uuid, 'roles'] as const,
  invitations: (uuid: string, status: string) => ['chambers', uuid, 'invitations', status] as const,
  dashboard: (uuid: string) => ['chambers', uuid, 'dashboard'] as const,
  audit: (uuid: string, params: ListParams) => ['chambers', uuid, 'audit', params] as const,
  activity: (uuid: string, user: string) => ['chambers', uuid, 'activity', user] as const,
};

/** Every cache that belongs to the selected practice (dropped when it changes). */
const practiceScoped = [['practice'], dashboardKeys.all, chamberKeys.all] as const;

/**
 * Drops the data of the previous practice: inactive caches are removed, the
 * screens on display start again from an empty state and fetch the new practice.
 */
export function resetPracticeCaches(queryClient: QueryClient): Promise<unknown> {
  return Promise.all(
    practiceScoped.flatMap((queryKey) => [
      queryClient.removeQueries({ queryKey, type: 'inactive' }),
      queryClient.resetQueries({ queryKey, type: 'active' }),
    ]),
  );
}

// ── Practices ─────────────────────────────────────────────────────────────

export function usePractices(enabled = true) {
  return useQuery({ queryKey: practicesKey, queryFn: () => apiRequest<PracticesData>('/practices'), enabled, staleTime: 60_000 });
}

export interface CurrentPractice {
  /** The practice requests go to (the selected one, else the API's default); null until loaded. */
  practice: Practice | null;
  practices: Practice[];
  isLoading: boolean;
  /**
   * Whether the user has a permission in the current practice. While the list
   * is not loaded (or could not be loaded) this answers true: the API checks
   * every request anyway and answers 403 `permission_denied`.
   */
  can: (permission: ChamberPermission) => boolean;
}

export function useCurrentPractice(): CurrentPractice {
  const { user } = useAuth();
  const advocate = Boolean(user?.roles.includes('advocate'));
  const selection = usePracticeSelection();
  const query = usePractices(advocate);
  const data = query.data;

  // A remembered practice the user no longer belongs to: fall back to the default.
  const stale = Boolean(data && selection.uuid && !data.items.some((p) => p.uuid === selection.uuid));
  useEffect(() => {
    if (stale) clearSelectedPractice();
  }, [stale]);

  return useMemo(() => {
    const items = data?.items ?? [];
    const practice = items.find((p) => p.uuid === selection.uuid) ?? items.find((p) => p.uuid === data?.default) ?? items[0] ?? null;
    return {
      practice,
      practices: items,
      isLoading: query.isPending && advocate,
      can: (permission: ChamberPermission) => (practice ? practice.permissions.includes(permission) : true),
    };
  }, [data, selection.uuid, query.isPending, advocate]);
}

/** Switch practice: remember it, drop the previous practice's data, open the dashboard. */
export function useSwitchPractice() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(
    (uuid: string) => {
      if (uuid === getSelectedPractice()) return;
      setSelectedPractice(uuid);
      void resetPracticeCaches(queryClient);
      router.navigate('/advocate');
    },
    [queryClient, router],
  );
}

// ── Invitations (invitee side) ────────────────────────────────────────────

export function useMyChamberInvitations(enabled = true) {
  return useQuery({
    queryKey: chamberKeys.myInvitations,
    queryFn: () => apiRequest<MyInvitationsData>('/chamber-invitations'),
    enabled,
  });
}

/** After joining / leaving / creating: the practice list, chamber screens and the dashboard change. */
function useRefreshMemberships() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: practicesKey }),
      queryClient.invalidateQueries({ queryKey: chamberKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
}

export function useRespondToInvitation() {
  const refresh = useRefreshMemberships();
  return useMutation({
    mutationFn: ({ uuid, accept }: { uuid: string; accept: boolean }) =>
      apiRequest<{ practice?: Practice; invitation?: ChamberInvitation }>(`/chamber-invitations/${uuid}/${accept ? 'accept' : 'reject'}`, { method: 'POST' }),
    onSuccess: () => refresh(),
  });
}

// ── Chambers ──────────────────────────────────────────────────────────────

export function useChamber(uuid: string) {
  return useQuery({ queryKey: chamberKeys.chamber(uuid), queryFn: () => apiRequest<{ chamber: Chamber }>(`/chambers/${uuid}`), enabled: uuid !== '' });
}

export function useSaveChamber(uuid?: string) {
  const refresh = useRefreshMemberships();
  return useMutation({
    mutationFn: (input: Partial<ChamberInput>) =>
      apiRequest<{ chamber: Chamber }>(uuid ? `/chambers/${uuid}` : '/chambers', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => refresh(),
  });
}

export function useLeaveChamber(uuid: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshMemberships();
  return useMutation({
    mutationFn: () => apiRequest<null>(`/chambers/${uuid}/leave`, { method: 'POST' }),
    onSuccess: async () => {
      // Working in the chamber that was left: back to the default practice.
      if (getSelectedPractice() === uuid) {
        clearSelectedPractice();
        await resetPracticeCaches(queryClient);
      }
      await refresh();
    },
  });
}

// ── Members ───────────────────────────────────────────────────────────────

export function useChamberMembers(uuid: string) {
  return useQuery({
    queryKey: chamberKeys.members(uuid),
    queryFn: () => apiRequest<{ items: Member[] }>(`/chambers/${uuid}/members`),
    enabled: uuid !== '',
  });
}

/** Member changes alter the chamber, its counts, the practice list and the selected practice's data. */
function useRefreshChamber(uuid: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chamberKeys.chamber(uuid) }),
      queryClient.invalidateQueries({ queryKey: practicesKey }),
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
}

export function useUpdateMember(uuid: string) {
  const refresh = useRefreshChamber(uuid);
  return useMutation({
    mutationFn: ({ user, ...input }: { user: string; role?: string; permissions?: string[] | null }) =>
      apiRequest<{ member: Member }>(`/chambers/${uuid}/members/${user}`, { method: 'PATCH', body: input }),
    onSuccess: () => refresh(),
  });
}

export function useRemoveMember(uuid: string) {
  const refresh = useRefreshChamber(uuid);
  return useMutation({
    mutationFn: ({ user, reassignTo }: { user: string; reassignTo: string | null }) =>
      apiRequest<{ reassigned: { cases: number; clients: number; hearings: number; tasks: number } }>(`/chambers/${uuid}/members/${user}`, {
        method: 'DELETE',
        body: reassignTo ? { reassign_to: reassignTo } : {},
      }),
    onSuccess: () => refresh(),
  });
}

export function useMemberActivity(uuid: string, user: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: chamberKeys.activity(uuid, user),
    queryFn: ({ pageParam }) => apiRequest<MemberActivityPage>(`/chambers/${uuid}/members/${user}/activity${queryString({ before: pageParam ?? undefined })}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_before ?? undefined,
    enabled: enabled && uuid !== '' && user !== '',
  });
}

// ── Roles ─────────────────────────────────────────────────────────────────

export function useChamberRoles(uuid: string) {
  return useQuery({ queryKey: chamberKeys.roles(uuid), queryFn: () => apiRequest<RolesData>(`/chambers/${uuid}/roles`), enabled: uuid !== '' });
}

export function useSaveRole(uuid: string) {
  const refresh = useRefreshChamber(uuid);
  return useMutation({
    mutationFn: ({ role, permissions }: { role: string; permissions: string[] | null }) =>
      apiRequest<unknown>(`/chambers/${uuid}/roles/${role}`, permissions ? { method: 'PUT', body: { permissions } } : { method: 'DELETE' }),
    onSuccess: () => refresh(),
  });
}

// ── Invitations (chamber side) ────────────────────────────────────────────

export function useChamberInvitations(uuid: string, status: 'pending' | 'all', enabled = true) {
  return useQuery({
    queryKey: chamberKeys.invitations(uuid, status),
    queryFn: () => apiRequest<{ items: ChamberInvitation[] }>(`/chambers/${uuid}/invitations${queryString({ status })}`),
    enabled: enabled && uuid !== '',
  });
}

export function useInviteMember(uuid: string) {
  const refresh = useRefreshChamber(uuid);
  return useMutation({
    mutationFn: (input: InvitationInput) => apiRequest<{ invitation: ChamberInvitation }>(`/chambers/${uuid}/invitations`, { method: 'POST', body: input }),
    onSuccess: () => refresh(),
  });
}

export function useCancelInvitation(uuid: string) {
  const refresh = useRefreshChamber(uuid);
  return useMutation({
    mutationFn: (invitation: string) => apiRequest<unknown>(`/chambers/${uuid}/invitations/${invitation}`, { method: 'DELETE' }),
    onSuccess: () => refresh(),
  });
}

// ── Dashboard and audit ───────────────────────────────────────────────────

export function useChamberDashboard(uuid: string, enabled = true) {
  return useQuery({
    queryKey: chamberKeys.dashboard(uuid),
    queryFn: () => apiRequest<ChamberDashboard>(`/chambers/${uuid}/dashboard`),
    enabled: enabled && uuid !== '',
  });
}

export function useChamberAudit(uuid: string, params: ListParams, enabled = true) {
  return useQuery({
    queryKey: chamberKeys.audit(uuid, params),
    queryFn: () => apiRequest<AuditPage>(`/chambers/${uuid}/audit${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled: enabled && uuid !== '',
  });
}

// ── Assignment ────────────────────────────────────────────────────────────

function useRefreshPractice() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: ['practice'] }), queryClient.invalidateQueries({ queryKey: dashboardKeys.all })]);
}

export function useAssignCase(caseUuid: string) {
  const refresh = useRefreshPractice();
  return useMutation({
    mutationFn: (input: { advocate_id: string; team: string[] }) =>
      apiRequest<CaseDetail>(`/cases/${caseUuid}/assignment`, { method: 'PUT', body: input }),
    onSuccess: () => refresh(),
  });
}

export function useAssignClient(clientUuid: string) {
  const refresh = useRefreshPractice();
  return useMutation({
    mutationFn: (input: { advocate_id: string }) => apiRequest<ClientDetail>(`/clients/${clientUuid}/assignment`, { method: 'PUT', body: input }),
    onSuccess: () => refresh(),
  });
}
