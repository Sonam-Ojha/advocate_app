/** Court tracker hooks (Phase 12). Same endpoints and query keys as the web copy (frontend/src/features/courts/queries.ts). */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dashboardKeys } from '@/features/dashboard/queries';
import { queryString, type ListParams } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type {
  BoardData,
  CaseCourtRecord,
  CauseListData,
  CauseListInput,
  CauseListItem,
  Court,
  CourtEntryInput,
  CourtStatus,
  Courtroom,
  CourtType,
  ReportInput,
  RoomData,
  TrackingInput,
} from './types';

/** How often the live board asks again while it is on screen. */
export const BOARD_REFRESH_MS = 30_000;

/**
 * The shared directory and board live under ['courts', …]; a case's court record and the practice's
 * cause list under ['practice', 'courts', …] so every practice write (and a practice switch) refreshes them.
 */
export const courtKeys = {
  all: ['courts'] as const,
  status: ['courts', 'status'] as const,
  directory: (params: ListParams) => ['courts', 'directory', params] as const,
  board: (court: string) => ['courts', 'board', court] as const,
  room: (uuid: string) => ['courts', 'room', uuid] as const,
  practice: ['practice', 'courts'] as const,
  record: (caseUuid: string) => ['practice', 'courts', 'record', caseUuid] as const,
  causeList: (from: string, to: string) => ['practice', 'courts', 'cause-list', from, to] as const,
};

/** After a write: practice data (court record, cause list, timeline), the board and the dashboards. */
function useInvalidateCourts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: courtKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
}

export function useCourtStatus(enabled = true) {
  return useQuery({ queryKey: courtKeys.status, queryFn: () => apiRequest<CourtStatus>('/courts/status'), enabled });
}

export function useCourts(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: courtKeys.directory(params),
    queryFn: () => apiRequest<Paginated<Court>>(`/courts${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAddCourt() {
  const invalidate = useInvalidateCourts();
  return useMutation({
    mutationFn: (input: { name: string; type: CourtType; city: string | null; state: string | null }) => apiRequest<Court>('/courts', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useAddCourtroom() {
  const invalidate = useInvalidateCourts();
  return useMutation({
    mutationFn: ({ court, ...input }: { court: string; name: string; judge_name: string | null }) =>
      apiRequest<Courtroom>(`/courts/${court}/courtrooms`, { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

/** Today's board: my rooms first, then the other rooms with a report today. Re-asked while on screen. */
export function useBoard(court = '', enabled = true) {
  return useQuery({
    queryKey: courtKeys.board(court),
    queryFn: () => apiRequest<BoardData>(`/courts/board${queryString({ court })}`),
    placeholderData: keepPreviousData,
    refetchInterval: BOARD_REFRESH_MS,
    enabled,
  });
}

export function useRoom(uuid: string) {
  return useQuery({
    queryKey: courtKeys.room(uuid),
    queryFn: () => apiRequest<RoomData>(`/courts/board/${uuid}`),
    enabled: uuid !== '',
    refetchInterval: BOARD_REFRESH_MS,
  });
}

export function useReportRoom(uuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateCourts();
  return useMutation({
    mutationFn: (input: ReportInput) => apiRequest<RoomData>(`/courts/board/${uuid}/updates`, { method: 'POST', body: input }),
    onSuccess: (data) => {
      queryClient.setQueryData(courtKeys.room(uuid), data);
      return invalidate();
    },
  });
}

export function useCauseList(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: courtKeys.causeList(from, to),
    queryFn: () => apiRequest<CauseListData>(`/courts/cause-list${queryString({ from, to })}`),
    placeholderData: keepPreviousData,
    enabled,
    refetchInterval: BOARD_REFRESH_MS,
  });
}

export function useSaveCauseListItem(caseUuid: string) {
  const invalidate = useInvalidateCourts();
  return useMutation({
    mutationFn: (input: CauseListInput) => apiRequest<CauseListItem>(`/cases/${caseUuid}/cause-list`, { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useRemoveCauseListItem() {
  const invalidate = useInvalidateCourts();
  return useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/courts/cause-list/${uuid}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useCaseCourtRecord(caseUuid: string) {
  return useQuery({
    queryKey: courtKeys.record(caseUuid),
    queryFn: () => apiRequest<CaseCourtRecord>(`/cases/${caseUuid}/court`),
    enabled: caseUuid !== '',
  });
}

/** Writes to a case's court record; each answers with the whole record. */
export function useCourtRecordMutations(caseUuid: string) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateCourts();
  const onSuccess = (data: CaseCourtRecord) => {
    queryClient.setQueryData(courtKeys.record(caseUuid), data);
    return invalidate();
  };
  const base = `/cases/${caseUuid}/court`;

  return {
    save: useMutation({ mutationFn: (input: TrackingInput) => apiRequest<CaseCourtRecord>(base, { method: 'PUT', body: input }), onSuccess }),
    refresh: useMutation({ mutationFn: () => apiRequest<CaseCourtRecord>(`${base}/refresh`, { method: 'POST' }), onSuccess }),
    addEntry: useMutation({ mutationFn: (input: CourtEntryInput) => apiRequest<CaseCourtRecord>(`${base}/entries`, { method: 'POST', body: input }), onSuccess }),
    updateEntry: useMutation({
      mutationFn: ({ uuid, ...input }: CourtEntryInput & { uuid: string }) => apiRequest<CaseCourtRecord>(`${base}/entries/${uuid}`, { method: 'PATCH', body: input }),
      onSuccess,
    }),
    removeEntry: useMutation({ mutationFn: (uuid: string) => apiRequest<CaseCourtRecord>(`${base}/entries/${uuid}`, { method: 'DELETE' }), onSuccess }),
  };
}
