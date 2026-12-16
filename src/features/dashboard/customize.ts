/**
 * Dashboard widgets (Phase 15, D3). The dashboard is not customizable (owner rule 2026-12-16): every widget of the role is
 * drawn in registry order; `GET /account/preferences` only says which ones are available.
 */
import type { AdvocateWidgetKey, ClientWidgetKey, DashboardWidgetPreference } from '@/features/preferences/types';

/** Registry order (used until the preferences have loaded, or when they cannot be loaded). */
export const ADVOCATE_WIDGETS: AdvocateWidgetKey[] = [
  'today_hearings',
  'upcoming_hearings',
  'active_cases',
  'pending_tasks',
  'recent_clients',
  'court_tracker',
  'income_summary',
  'expense_summary',
  'pending_fees',
  'recent_documents',
  'unread_messages',
  'notifications',
  'quick_actions',
  'ai_shortcuts',
  'chambers',
  'account_setup',
];

export const CLIENT_WIDGETS: ClientWidgetKey[] = ['next_hearing', 'my_cases', 'case_status', 'my_advocate', 'shared_documents', 'my_fees', 'unread_messages', 'notifications', 'account_setup'];

/**
 * The layout to draw now that the dashboard is not customizable (owner rule 2026-12-16): every known widget, visible, in
 * registry order, keeping only the server's availability (locked widgets stay locked with their reason).
 */
export function fixedLayout(saved: DashboardWidgetPreference[] | undefined, registry: readonly string[]): DashboardWidgetPreference[] {
  const byKey = new Map((saved ?? []).map((widget) => [widget.key, widget]));
  return registry.map((key) => ({ key, available: true, module: null, reason: null, ...byKey.get(key), visible: true }));
}

/** Splits widgets over two columns on wide screens, keeping the reading order row by row. */
export function splitColumns<T>(items: T[]): { left: T[]; right: T[] } {
  return { left: items.filter((_, index) => index % 2 === 0), right: items.filter((_, index) => index % 2 === 1) };
}
