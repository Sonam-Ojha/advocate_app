/**
 * Preferences contract (Phase 15, D2–D4, D6; docs/PHASE_15_PLAN.md section 3).
 * GET / PATCH /account/preferences, POST /account/preferences/reset, PATCH /account/onboarding.
 * Keep in sync with the backend and the web copy.
 */
import type { FontSizeChoice } from '@/lib/fontScale';
import type { ThemePreference } from '@/theme/scheme';

export type AdvocateWidgetKey =
  | 'today_hearings'
  | 'upcoming_hearings'
  | 'active_cases'
  | 'pending_tasks'
  | 'recent_clients'
  | 'court_tracker'
  | 'income_summary'
  | 'expense_summary'
  | 'pending_fees'
  | 'recent_documents'
  | 'unread_messages'
  | 'notifications'
  | 'quick_actions'
  | 'ai_shortcuts'
  | 'chambers'
  | 'account_setup';

export type ClientWidgetKey =
  | 'next_hearing'
  | 'my_cases'
  | 'case_status'
  | 'my_advocate'
  | 'shared_documents'
  | 'my_fees'
  | 'unread_messages'
  | 'notifications'
  | 'account_setup';

export type WidgetKey = AdvocateWidgetKey | ClientWidgetKey;

/** Why the server marks a widget or quick action as not usable. */
export type UnavailableReason = 'no_practice' | 'permission' | 'subscription' | 'feature_off';

export interface DashboardWidgetPreference {
  key: string;
  visible: boolean;
  available: boolean;
  module: string | null;
  reason: UnavailableReason | null;
}

export type QuickActionKey =
  | 'new_case'
  | 'add_client'
  | 'schedule_hearing'
  | 'upload_document'
  | 'add_task'
  | 'add_case_note'
  | 'record_income'
  | 'record_expense'
  | 'record_payment'
  | 'new_message'
  | 'create_reminder'
  | 'ask_legal_ai'
  | 'edit_profile';

export interface QuickActionCatalogueItem {
  key: string;
  available: boolean;
  module: string | null;
  reason: UnavailableReason | null;
}

export interface OnboardingStep {
  key: string;
  /** `action`: done when the data exists (first case, …); `seen`: done once marked seen. */
  kind: 'action' | 'seen';
  done: boolean;
}

export interface OnboardingState {
  role: 'advocate' | 'client';
  steps: OnboardingStep[];
  progress: { done: number; total: number };
  dismissed_at: string | null;
  completed_at: string | null;
  seen_tips: string[];
}

export interface Preferences {
  theme: ThemePreference;
  font_size: FontSizeChoice;
  dashboard: { widgets: DashboardWidgetPreference[]; is_default: boolean };
  quick_actions: { selected: string[]; catalogue: QuickActionCatalogueItem[]; is_default: boolean };
  onboarding: OnboardingState;
}

export interface PreferencesUpdate {
  theme?: ThemePreference;
  font_size?: FontSizeChoice;
  dashboard?: { widgets: { key: string; visible: boolean }[] };
  quick_actions?: { selected: string[] };
}

export type PreferencesResetSection = 'dashboard' | 'quick_actions' | 'all';

export type OnboardingAction = 'dismiss' | 'resume' | 'replay' | 'complete' | 'seen';

/** Coach-mark tips (contextual hints), stored as seen in `onboarding.seen_tips`. */
export type TipKey = 'ai_button' | 'chat' | 'search' | 'customize' | 'intro';

/** `auth/me` → `preferences` (applied at start-up). */
export interface UserPreferencesSummary {
  theme: ThemePreference;
  font_size: FontSizeChoice;
}
