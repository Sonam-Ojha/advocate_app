import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The practice (independent practice or chamber) the advocate works in
 * (Phase 08). Sent as `X-Practice: <uuid>` on every API request; without it
 * the API uses the user's default practice.
 *
 * The uuid is not a secret, so it is kept like the language preference:
 * AsyncStorage (localStorage on the web). It is cleared on sign-out and when
 * the API answers 403 `practice_unavailable`.
 */
export const PRACTICE_STORAGE_KEY = 'lw.practice';

interface SelectionState {
  /** Selected practice uuid, or null for the default practice. */
  uuid: string | null;
  /** Set when the API refused the stored practice (removed, left, suspended); cleared by the next switch. */
  lost: boolean;
}

let state: SelectionState = { uuid: null, lost: false };
const listeners = new Set<() => void>();

function emit(next: SelectionState): void {
  state = next;
  for (const listener of listeners) listener();
}

function persist(uuid: string | null): void {
  void (uuid ? AsyncStorage.setItem(PRACTICE_STORAGE_KEY, uuid) : AsyncStorage.removeItem(PRACTICE_STORAGE_KEY)).catch(() => undefined);
}

/** uuid for the `X-Practice` header (null = no header). */
export function getSelectedPractice(): string | null {
  return state.uuid;
}

/** Selects a practice (null = the default practice) and remembers it on this device. */
export function setSelectedPractice(uuid: string | null): void {
  emit({ uuid, lost: false });
  persist(uuid);
}

/** Forgets the selection, e.g. on sign-out. */
export function clearSelectedPractice(): void {
  emit({ uuid: null, lost: false });
  persist(null);
}

/** The API refused the selected practice: fall back to the default one and say so once. */
export function markSelectedPracticeLost(): void {
  emit({ uuid: null, lost: true });
  persist(null);
}

export function dismissPracticeLost(): void {
  if (state.lost) emit({ ...state, lost: false });
}

/** Reads the remembered practice at start-up (before the first request). */
export async function restoreSavedPractice(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(PRACTICE_STORAGE_KEY);
    if (saved && saved !== state.uuid) emit({ uuid: saved, lost: false });
  } catch {
    // Storage unavailable: use the default practice.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => state;

/** Current selection; re-renders when it changes. */
export function usePracticeSelection(): SelectionState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
