/** Hearings, tasks and reminder settings hooks (Phase 07). Query keys live under ['practice'] so practice writes refresh them too. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { dashboardKeys } from '@/features/dashboard/queries';
import { queryString, type ListParams } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type {
  CalendarRange,
  CaseHearings,
  Hearing,
  HearingInput,
  HearingOutcomeInput,
  PracticeMember,
  Reminder,
  ReminderSettingsData,
  ReminderSettingsValues,
  Task,
  TaskInput,
} from './types';

export const hearingKeys = {
  all: ['practice', 'hearings'] as const,
  calendar: (from: string, to: string) => ['practice', 'hearings', 'calendar', from, to] as const,
  hearing: (uuid: string) => ['practice', 'hearings', 'detail', uuid] as const,
  reminders: (uuid: string) => ['practice', 'hearings', 'detail', uuid, 'reminders'] as const,
  forCase: (caseUuid: string) => ['practice', 'hearings', 'case', caseUuid] as const,
  myCase: (caseUuid: string) => ['practice', 'hearings', 'my-case', caseUuid] as const,
  overdue: ['practice', 'hearings', 'overdue'] as const,
  settings: ['practice', 'reminder-settings'] as const,
};

export const taskKeys = {
  all: ['practice', 'tasks'] as const,
  list: (params: ListParams) => ['practice', 'tasks', 'list', params] as const,
  calendar: (from: string, to: string) => ['practice', 'tasks', 'calendar', from, to] as const,
  task: (uuid: string) => ['practice', 'tasks', 'detail', uuid] as const,
  members: ['practice', 'members'] as const,
};

/** After a write: refresh hearings, tasks, cases (counts, next hearing, timeline) and the dashboards. */
function useInvalidate() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['practice'] }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
}

// ── Hearings ──────────────────────────────────────────────────────────────

export function useHearingCalendar(from: string, to: string) {
  return useQuery({
    queryKey: hearingKeys.calendar(from, to),
    queryFn: () => apiRequest<CalendarRange<Hearing>>(`/hearings${queryString({ from, to })}`),
    placeholderData: keepPreviousData,
  });
}

/** Past hearings still without an outcome, oldest first (the dashboard's "Next date pending" card). */
export function useOverdueHearings(enabled = true) {
  return useQuery({
    queryKey: hearingKeys.overdue,
    queryFn: () => apiRequest<Paginated<Hearing>>(`/hearings${queryString({ scope: 'overdue', per_page: 5 })}`),
    enabled,
  });
}

export function useHearing(uuid: string) {
  return useQuery({
    queryKey: hearingKeys.hearing(uuid),
    queryFn: () => apiRequest<{ hearing: Hearing }>(`/hearings/${uuid}`),
    enabled: uuid !== '',
  });
}

export function useHearingReminders(uuid: string) {
  return useQuery({
    queryKey: hearingKeys.reminders(uuid),
    queryFn: () => apiRequest<{ items: Reminder[] }>(`/hearings/${uuid}/reminders`),
    enabled: uuid !== '',
  });
}

export function useCaseHearings(caseUuid: string) {
  return useQuery({
    queryKey: hearingKeys.forCase(caseUuid),
    queryFn: () => apiRequest<CaseHearings>(`/cases/${caseUuid}/hearings`),
    enabled: caseUuid !== '',
  });
}

/** Client portal: the hearing history of one of the client's cases (no notes). */
export function useMyCaseHearings(caseUuid: string) {
  return useQuery({
    queryKey: hearingKeys.myCase(caseUuid),
    queryFn: () => apiRequest<{ items: Hearing[] }>(`/my/cases/${caseUuid}/hearings`),
    enabled: caseUuid !== '',
  });
}

export function useScheduleHearing() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ caseUuid, input }: { caseUuid: string; input: HearingInput }) =>
      apiRequest<{ hearing: Hearing }>(`/cases/${caseUuid}/hearings`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateHearing(uuid: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: Partial<HearingInput> & { outcome?: string | null; adjournment_reason?: string | null }) =>
      apiRequest<{ hearing: Hearing }>(`/hearings/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: () => invalidate(),
  });
}

export function useRecordOutcome(uuid: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: HearingOutcomeInput) => apiRequest<{ hearing: Hearing }>(`/hearings/${uuid}/outcome`, { method: 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

// ── Reminder settings ─────────────────────────────────────────────────────

export function useReminderSettings(enabled = true) {
  return useQuery({ queryKey: hearingKeys.settings, queryFn: () => apiRequest<ReminderSettingsData>('/reminder-settings'), enabled });
}

export function useSaveReminderSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReminderSettingsValues | null) =>
      apiRequest<ReminderSettingsData>('/reminder-settings', input ? { method: 'PUT', body: input } : { method: 'DELETE' }),
    onSuccess: (data) => queryClient.setQueryData(hearingKeys.settings, data),
  });
}

// ── Tasks ─────────────────────────────────────────────────────────────────

export function useTasks(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: taskKeys.list(params),
    queryFn: () => apiRequest<Paginated<Task>>(`/tasks${queryString(params)}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useTaskCalendar(from: string, to: string) {
  return useQuery({
    queryKey: taskKeys.calendar(from, to),
    queryFn: () => apiRequest<CalendarRange<Task>>(`/tasks${queryString({ status: 'all', from, to })}`),
    placeholderData: keepPreviousData,
  });
}

export function useTask(uuid: string) {
  return useQuery({ queryKey: taskKeys.task(uuid), queryFn: () => apiRequest<{ task: Task }>(`/tasks/${uuid}`), enabled: uuid !== '' });
}

/** Active members of the selected practice (everyone for `work.assign`, otherwise only yourself). */
export function usePracticeMembers(enabled = true) {
  return useQuery({ queryKey: taskKeys.members, queryFn: () => apiRequest<{ items: PracticeMember[] }>('/practice/members'), enabled });
}

export function useSaveTask(uuid?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: TaskInput) => apiRequest<{ task: Task }>(uuid ? `/tasks/${uuid}` : '/tasks', { method: uuid ? 'PATCH' : 'POST', body: input }),
    onSuccess: () => invalidate(),
  });
}

/** Complete or reopen a task. */
export function useToggleTask() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ uuid, done }: { uuid: string; done: boolean }) =>
      apiRequest<{ task: Task }>(`/tasks/${uuid}/${done ? 'complete' : 'reopen'}`, { method: 'POST' }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/tasks/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => invalidate(),
  });
}
