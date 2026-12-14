/**
 * The focused screen's own header action (Phase 15, D9): one icon button beside search and the
 * bell (e.g. the dashboard's "Customize"). A screen sets it while focused and clears it on blur.
 */
import { useFocusEffect } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useSyncExternalStore } from 'react';

export interface HeaderAction {
  key: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  /** Shown as pressed (e.g. edit mode is on). */
  active?: boolean;
}

let action: HeaderAction | null = null;
const listeners = new Set<() => void>();

export function setHeaderAction(next: HeaderAction | null): void {
  action = next;
  for (const listener of listeners) listener();
}

export function clearHeaderAction(key: string): void {
  if (action?.key === key) setHeaderAction(null);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const read = () => action;

export function useHeaderActionValue(): HeaderAction | null {
  return useSyncExternalStore(subscribe, read, read);
}

/** Registers the action while the screen is focused. */
export function useHeaderAction(next: HeaderAction | null): void {
  const key = next?.key ?? null;
  const label = next?.label;
  const active = next?.active;
  const onPress = next?.onPress;
  const icon = next?.icon;
  useFocusEffect(
    useCallback(() => {
      if (!key || !onPress || !icon || !label) return undefined;
      setHeaderAction({ key, label, icon, onPress, active });
      return () => clearHeaderAction(key);
    }, [key, label, active, onPress, icon]),
  );
}
