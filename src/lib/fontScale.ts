/**
 * Text size chosen by the person (Phase 14, D11): Small, Default, Large or Extra Large, for the
 * whole app. Applied by the shared `Text` component and the text inputs. The choice is not
 * sensitive, so it is kept like the language: AsyncStorage (localStorage on the web).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export const FONT_SIZES = ['small', 'default', 'large', 'xlarge'] as const;
export type FontSizeChoice = (typeof FONT_SIZES)[number];

export const FONT_SCALES: Record<FontSizeChoice, number> = { small: 0.875, default: 1, large: 1.15, xlarge: 1.3 };

export const FONT_SIZE_STORAGE_KEY = 'lw.fontSize';

let current: FontSizeChoice = 'default';
const listeners = new Set<() => void>();

function isChoice(value: unknown): value is FontSizeChoice {
  return typeof value === 'string' && (FONT_SIZES as readonly string[]).includes(value);
}

export function getFontSize(): FontSizeChoice {
  return current;
}

/** Applies a size everywhere at once and remembers it on this device. */
export function setFontSize(choice: FontSizeChoice): void {
  if (!isChoice(choice) || choice === current) return;
  current = choice;
  for (const listener of listeners) listener();
  void AsyncStorage.setItem(FONT_SIZE_STORAGE_KEY, choice).catch(() => undefined);
}

/** Reads the remembered size at start-up. */
export async function restoreSavedFontSize(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (isChoice(saved) && saved !== current) {
      current = saved;
      for (const listener of listeners) listener();
    }
  } catch {
    // Storage unavailable: default size.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => current;

export function useFontSize(): FontSizeChoice {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Multiplier for font sizes and line heights. */
export function useFontScale(): number {
  return FONT_SCALES[useFontSize()];
}

/** A font size or line height at the chosen scale (whole points, so text stays crisp). */
export function scaled(size: number, scale: number): number {
  return Math.round(size * scale);
}
