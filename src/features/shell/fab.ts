/**
 * Floating action buttons above the bottom navigation (Phase 14, D7): the Legal AI button for
 * advocates (bottom-right) and a screen's own action, e.g. "New chat", stacked ABOVE it. All
 * offsets come from tokens, the safe-area insets and the tab bar height, in one place, so the two
 * buttons can never overlap (tested).
 */
import { useSyncExternalStore } from 'react';
import type { LucideIcon } from 'lucide-react-native';

import type { NavigationStyle } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

/** Diameter of a floating button (56 pt). */
export const FAB_SIZE = tokens.layout.touchTarget + tokens.space.sm + tokens.space.xs;
/** Space between two stacked buttons. */
export const FAB_GAP = tokens.space.sm + tokens.space.xs;
/** Space between the buttons and the tab bar / screen edge. */
export const FAB_MARGIN = tokens.space.md;

/** Height of the bottom tab bar (the same value RoleTabs gives it): 64 pt plus the home-indicator inset. */
export function bottomBarHeight(insetBottom: number): number {
  return tokens.space.xxl + tokens.space.md + insetBottom;
}

export interface FabFrame {
  /** Distance from the bottom of the window. */
  bottom: number;
  right: number;
  size: number;
}

export interface FabLayout {
  ai: FabFrame | null;
  action: FabFrame | null;
}

/**
 * Where the buttons go. With a bottom bar they sit above it; with the side rail (tablet,
 * landscape) above the bottom safe area. The screen action is stacked above the AI button.
 */
export function fabLayout(input: {
  navigation: NavigationStyle;
  insetBottom: number;
  insetRight: number;
  showAi: boolean;
  showAction: boolean;
}): FabLayout {
  const base = (input.navigation === 'bottom' ? bottomBarHeight(input.insetBottom) : input.insetBottom) + FAB_MARGIN;
  const right = input.insetRight + FAB_MARGIN;
  const ai = input.showAi ? { bottom: base, right, size: FAB_SIZE } : null;
  const action = input.showAction ? { bottom: ai ? ai.bottom + ai.size + FAB_GAP : base, right, size: FAB_SIZE } : null;
  return { ai, action };
}

/** Room a scrolling list keeps free at its end so its last rows are not under the buttons. */
export function fabClearance(count: number): number {
  return count <= 0 ? 0 : count * FAB_SIZE + (count - 1) * FAB_GAP + FAB_MARGIN * 2;
}

/** Two frames overlap (same right edge, measured from the bottom). */
export function framesOverlap(a: FabFrame, b: FabFrame): boolean {
  const aTop = a.bottom + a.size;
  const bTop = b.bottom + b.size;
  return a.bottom < bTop && b.bottom < aTop;
}

// ── The current screen's own floating action ─────────────────────────────

export interface ScreenAction {
  key: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  /** Show the label beside the icon (e.g. at the top of a list; icon only while scrolling down). */
  extended?: boolean;
  testID?: string;
}

let action: ScreenAction | null = null;
const listeners = new Set<() => void>();

/** A screen registers its action while focused (and clears it when it loses focus). */
export function setScreenAction(next: ScreenAction | null): void {
  action = next;
  for (const listener of listeners) listener();
}

export function clearScreenAction(key: string): void {
  if (action?.key === key) setScreenAction(null);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => action;

export function useScreenAction(): ScreenAction | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
