/**
 * Hearings, reminders and tasks API contract (Phase 07).
 * Keep in sync with backend App\Http\Resources\Hearings\*, App\Http\Resources\Tasks\TaskResource
 * and docs/HEARINGS_AND_REMINDERS.md.
 */
export const HEARING_STATUSES = ['scheduled', 'held', 'adjourned', 'cancelled'] as const;
export const HEARING_OUTCOMES = ['held', 'adjourned', 'cancelled'] as const;
export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const TASK_STATUSES = ['open', 'in_progress', 'completed'] as const;
export const REMINDER_STATUSES = ['pending', 'queued', 'sent', 'skipped', 'cancelled', 'failed'] as const;

export type HearingStatus = (typeof HEARING_STATUSES)[number];
export type HearingOutcomeStatus = (typeof HEARING_OUTCOMES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

export interface HearingLink {
  uuid: string;
  hearing_date: string;
  status: HearingStatus;
}

export interface Hearing {
  uuid: string;
  case: { uuid: string; title: string; case_number: string | null } | null;
  hearing_date: string;
  hearing_time: string | null;
  court_name: string | null;
  courtroom: string | null;
  judge_name: string | null;
  purpose: string | null;
  /** Advocate-only preparation notes (absent for clients). */
  notes?: string | null;
  status: HearingStatus;
  outcome: string | null;
  adjournment_reason: string | null;
  outcome_recorded_at: string | null;
  /** Member the hearing is assigned to (Phase 08). */
  assignee?: { uuid: string; name: string } | null;
  previous: HearingLink | null;
  next: HearingLink | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface HearingInput {
  hearing_date: string;
  hearing_time: string | null;
  court_name: string | null;
  courtroom: string | null;
  judge_name: string | null;
  purpose: string | null;
  notes: string | null;
  /** Member uuid or null; someone other than yourself needs `work.assign` (Phase 08). */
  assigned_to?: string | null;
}

export interface HearingOutcomeInput {
  status: HearingOutcomeStatus;
  outcome: string | null;
  adjournment_reason: string | null;
  next_hearing?: { hearing_date: string; hearing_time: string | null; purpose: string | null; courtroom: string | null };
}

export interface ReminderDelivery {
  channel: string;
  provider: string | null;
  status: string;
  error_code: string | null;
  sent_at: string | null;
}

export interface Reminder {
  uuid: string;
  audience: 'advocate' | 'client';
  recipient: string | null;
  days_before: number;
  hearing_date: string;
  remind_at: string;
  status: ReminderStatus;
  skip_reason: string | null;
  sent_at: string | null;
  deliveries: ReminderDelivery[];
}

export interface CalendarRange<T> {
  from: string;
  to: string;
  items: T[];
}

export interface CaseHearings {
  /** uuid of the next scheduled hearing, if any. */
  next: string | null;
  items: Hearing[];
}

export interface Task {
  uuid: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  due_time: string | null;
  overdue: boolean;
  case: { uuid: string; title: string; case_number: string | null } | null;
  assignee: { uuid: string; name: string } | null;
  created_by: { uuid: string; name: string } | null;
  completed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface TaskInput {
  title: string;
  description: string | null;
  priority: TaskPriority;
  status?: TaskStatus;
  due_date: string | null;
  due_time: string | null;
  case_id: string | null;
  assigned_to: string | null;
}

/** GET /practice/members: everyone for callers with `work.assign`, otherwise only yourself (Phase 08). */
export interface PracticeMember {
  uuid: string;
  name: string;
  /** Membership role (Phase 08). */
  role?: string;
  me: boolean;
}

export interface ReminderSettingsValues {
  advocate_days: number[];
  client_days: number[];
  send_time: string;
  client_reminders: boolean;
}

export interface ReminderSettingsData {
  settings: ReminderSettingsValues & { customized: boolean; timezone: string };
  defaults: ReminderSettingsValues;
  limits: { max_offsets: number; max_days_before: number };
  can_edit: boolean;
}
