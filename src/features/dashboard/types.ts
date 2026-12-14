/**
 * Dashboard API contract (GET /dashboard/advocate, /dashboard/client).
 * Keep in sync with backend App\Services\Dashboard\* and the web copy
 * (frontend/src/features/dashboard/types.ts).
 */

import type { FeesWidgetData, MyFeeSummary } from '@/features/finance/types';

/** Product modules a widget depends on (backend App\Enums\DashboardModule). */
export type DashboardModule =
  | 'cases'
  | 'hearings'
  | 'clients'
  | 'documents'
  | 'tasks'
  | 'billing'
  | 'court_tracker'
  | 'legal_ai'
  | 'messaging';

/**
 * A widget either carries real data (`ready`, possibly empty) or reports that
 * its module is not built yet (`unavailable`, no data at all).
 */
export type Widget<T> =
  | { status: 'ready'; module: null; data: T }
  | { status: 'unavailable'; module: DashboardModule; data: null };

/** Widgets whose modules arrive in later phases; their data shape is defined then. */
export type ModuleWidget = Widget<Record<string, unknown>>;

export interface NotificationItem {
  id: string;
  kind: string;
  /** Already translated by the API into the request language. */
  title: string;
  body: string;
  read: boolean;
  created_at: string | null;
}

export interface NotificationsData {
  unread_count: number;
  items: NotificationItem[];
}

export type SetupItemKey = 'email' | 'password' | 'enrollment_number' | 'bar_council';

export interface AccountSetupData {
  completed: number;
  total: number;
  items: { key: SetupItemKey; done: boolean }[];
}

export type QuickActionKey =
  | 'edit_profile'
  | 'new_case'
  | 'add_client'
  | 'schedule_hearing'
  | 'add_task'
  | 'upload_document'
  | 'ask_legal_ai'
  | 'new_message'
  // Phase 15 (D4)
  | 'add_case_note'
  | 'record_income'
  | 'record_expense'
  | 'record_payment'
  | 'create_reminder';

export interface QuickAction {
  key: QuickActionKey;
  available: boolean;
  module: DashboardModule | null;
  /** Phase 15: why it is not available (permission, subscription, feature). */
  reason?: string | null;
}

/** Phase 15 (D3): unread chat messages and the latest conversations' names (never message text). */
export interface MessagesWidgetData {
  unread_total: number;
  conversations: { uuid: string; title: string; type: string; unread: number }[];
}

export type CaseStatus = 'active' | 'pending' | 'closed';

/** Advocate: case counts (not archived) and recently updated cases (Phase 05). */
export interface CasesWidgetData {
  total: number;
  active: number;
  pending: number;
  closed: number;
  recent: { uuid: string; title: string; case_number: string | null; status: CaseStatus; next_hearing_date: string | null; clients: string[] }[];
}

/** Advocate: scheduled hearings (Phase 07). `uuid` is the case, `hearing_uuid` the hearing. */
export interface HearingsWidgetData {
  today: number;
  this_week: number;
  overdue: number;
  items: {
    uuid: string;
    hearing_uuid: string;
    title: string;
    case_number: string | null;
    court_name: string | null;
    courtroom: string | null;
    purpose: string | null;
    date: string;
    time: string | null;
  }[];
}

/** Advocate: open tasks and deadlines (Phase 07). */
export interface TasksWidgetData {
  open: number;
  due_today: number;
  overdue: number;
  urgent: number;
  items: {
    uuid: string;
    title: string;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    status: 'open' | 'in_progress' | 'completed';
    due_date: string | null;
    due_time: string | null;
    overdue: boolean;
    case: { uuid: string; title: string } | null;
  }[];
}

export interface ClientsWidgetData {
  total: number;
  with_portal: number;
  recent: { uuid: string; name: string; phone: string | null; portal_status: 'none' | 'invited' | 'expired' | 'linked' }[];
}

/** Client: cases linked to the account through accepted invitations. */
export interface MyCasesWidgetData {
  linked: boolean;
  total: number;
  items: { uuid: string; title: string; case_number: string | null; status: CaseStatus; court_name: string | null; next_hearing_date: string | null }[];
}

export interface NextHearingWidgetData {
  case: {
    uuid: string;
    title: string;
    case_number: string | null;
    court_name: string | null;
    courtroom: string | null;
    purpose: string | null;
    date: string;
    time: string | null;
  } | null;
}

export interface CaseStatusWidgetData {
  active: number;
  pending: number;
  closed: number;
}

export interface MyAdvocatesWidgetData {
  items: { name: string; practice: string | null; phone: string | null; email: string | null }[];
}

/** Advocate: documents in the practice (Phase 06). */
export interface DocumentsWidgetData {
  total: number;
  this_week: number;
  shared: number;
  recent: { uuid: string; title: string; category: string; extension: string | null; case: { uuid: string; title: string }; created_at: string | null }[];
}

/** Client: documents shared with them (Phase 06). */
export interface SharedDocumentsWidgetData {
  total: number;
  recent: { uuid: string; title: string; category: string; extension: string | null; case: { uuid: string; title: string }; updated_at: string | null }[];
}

/** One member's open work in a chamber (Phase 08; same shape as GET /chambers/{chamber}/dashboard members). */
export interface ChamberWorkload {
  user: { uuid: string; name: string };
  role: string;
  active_cases: number;
  hearings_next_7_days: number;
  overdue_hearings: number;
  open_tasks: number;
  overdue_tasks: number;
  documents_30_days: number;
  last_activity_at: string | null;
}

/**
 * Advocate: chamber invitations waiting for an answer, the chambers the user
 * belongs to, and — only when the selected practice is a chamber and the user
 * has `chamber.statistics` — that chamber's top 5 workload (Phase 08). Always ready.
 */
export interface ChambersWidgetData {
  invitations: { uuid: string; chamber: { uuid: string; name: string }; role: string; expires_at: string | null }[];
  memberships: { uuid: string; name: string; role: string }[];
  current: { uuid: string; name: string; members: number; pending_invitations: number; workload: ChamberWorkload[] } | null;
}

/**
 * Advocate: Legal AI assistant summary (Phase 09). Ready when the feature is on
 * and the user may use it; `available` / `reason` follow GET /ai/status
 * (`daily_request_limit` null = no limit).
 */
export interface LegalAiWidgetData {
  available: boolean;
  reason: 'disabled' | 'not_configured' | 'consent_required' | null;
  conversations: number;
  requests_today: number;
  daily_request_limit: number | null;
  recent: { uuid: string; title: string; last_message_at: string | null }[];
}

export type PracticeType = 'individual_practice' | 'chamber' | 'law_firm';

export interface AdvocateDashboardData {
  user: { name: string };
  /** The selected practice (X-Practice header) or the default one; `type` is individual_practice | chamber | law_firm. */
  practice: { uuid: string; name: string; type: PracticeType; role: string } | null;
  verification_status: 'unverified' | 'pending' | 'verified';
  widgets: {
    cases: Widget<CasesWidgetData>;
    hearings: Widget<HearingsWidgetData>;
    tasks: Widget<TasksWidgetData>;
    clients: Widget<ClientsWidgetData>;
    documents: Widget<DocumentsWidgetData>;
    chambers: Widget<ChambersWidgetData>;
    fees: Widget<FeesWidgetData>;
    court_tracker: ModuleWidget;
    legal_ai: Widget<LegalAiWidgetData>;
    notifications: Widget<NotificationsData>;
    account_setup: Widget<AccountSetupData>;
    /** Phase 15; absent from older servers. */
    messages?: Widget<MessagesWidgetData>;
  }
  quick_actions: QuickAction[];
  generated_at: string;
}

export interface ClientDashboardData {
  user: { name: string };
  widgets: {
    cases: Widget<MyCasesWidgetData>;
    next_hearing: Widget<NextHearingWidgetData>;
    case_status: Widget<CaseStatusWidgetData>;
    documents: Widget<SharedDocumentsWidgetData>;
    advocate: Widget<MyAdvocatesWidgetData>;
    payments: Widget<MyFeeSummary>;
    notifications: Widget<NotificationsData>;
    account_setup: Widget<AccountSetupData>;
    /** Phase 15; absent from older servers. */
    messages?: Widget<MessagesWidgetData>;
  }
  generated_at: string;
}
