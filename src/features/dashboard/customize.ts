/**
 * Customizable dashboard (Phase 15, D3, D4): the widget layout and the quick-action selection
 * come from `GET /account/preferences` (the server validates keys and decides availability).
 * These pure helpers apply the edits made in edit mode before they are saved with
 * `PATCH /account/preferences`.
 */
import type { AdvocateWidgetKey, ClientWidgetKey, DashboardWidgetPreference, QuickActionCatalogueItem } from '@/features/preferences/types';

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

/** The layout to draw: the saved one, or every known widget visible in registry order. */
export function layoutFor(saved: DashboardWidgetPreference[] | undefined, registry: readonly string[]): DashboardWidgetPreference[] {
  if (saved && saved.length > 0) return saved.filter((widget) => registry.includes(widget.key));
  return registry.map((key) => ({ key, visible: true, available: true, module: null, reason: null }));
}

/** Moves a widget up (-1) or down (+1); unchanged at the ends. */
export function moveItem<T extends { key: string }>(list: T[], key: string, delta: -1 | 1): T[] {
  const from = list.findIndex((item) => item.key === key);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function moveToTop<T extends { key: string }>(list: T[], key: string): T[] {
  const from = list.findIndex((item) => item.key === key);
  if (from <= 0) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  return [item, ...next];
}

export function toggleVisible(list: DashboardWidgetPreference[], key: string): DashboardWidgetPreference[] {
  return list.map((item) => (item.key === key ? { ...item, visible: !item.visible } : item));
}

/** The PATCH body for the layout: only keys and visibility (the server adds the rest). */
export function layoutBody(list: DashboardWidgetPreference[]): { widgets: { key: string; visible: boolean }[] } {
  return { widgets: list.map(({ key, visible }) => ({ key, visible })) };
}

// ── Quick actions ────────────────────────────────────────────────────────

export interface QuickActionChoice extends QuickActionCatalogueItem {
  selected: boolean;
}

/** Selected actions first (in the saved order), then the rest of the catalogue. */
export function quickActionChoices(selected: string[], catalogue: QuickActionCatalogueItem[]): QuickActionChoice[] {
  const byKey = new Map(catalogue.map((item) => [item.key, item]));
  const chosen = selected.filter((key) => byKey.has(key)).map((key) => ({ ...(byKey.get(key) as QuickActionCatalogueItem), selected: true }));
  const rest = catalogue.filter((item) => !selected.includes(item.key)).map((item) => ({ ...item, selected: false }));
  return [...chosen, ...rest];
}

export function toggleQuickAction(list: QuickActionChoice[], key: string): QuickActionChoice[] {
  const toggled = list.map((item) => (item.key === key ? { ...item, selected: !item.selected } : item));
  // Keep selected ones together at the top, in their order.
  return [...toggled.filter((item) => item.selected), ...toggled.filter((item) => !item.selected)];
}

export function selectedKeys(list: QuickActionChoice[]): string[] {
  return list.filter((item) => item.selected).map((item) => item.key);
}

/** Splits widgets over two columns on wide screens, keeping the reading order row by row. */
export function splitColumns<T>(items: T[]): { left: T[]; right: T[] } {
  return { left: items.filter((_, index) => index % 2 === 0), right: items.filter((_, index) => index % 2 === 1) };
}
