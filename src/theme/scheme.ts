/**
 * Colour scheme (Phase 15, D1): light, dark or follow the system.
 *
 * The person's choice is a preference (`system` | `light` | `dark`), kept on this device for a
 * flash-free start (AsyncStorage `lw.theme`, not sensitive) and on the server
 * (`/account/preferences` `theme`, synchronised by the ThemeSync in the providers). The active
 * scheme is what the app draws right now: the preference, or the system's scheme for `system`.
 * `tokens.color` reads the active scheme on every access, and `themedStyles()` builds one
 * style sheet per scheme.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import { useSyncExternalStore } from 'react';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ColorScheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'lw.theme';

let preference: ThemePreference = 'system';
/** A scheme forced regardless of the preference (light on the signed-out screens). */
let override: ColorScheme | null = null;
let systemScheme: ColorScheme = readSystemScheme();
let active: ColorScheme = resolve();
const listeners = new Set<() => void>();

function readSystemScheme(): ColorScheme {
  try {
    return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function resolve(): ColorScheme {
  if (override) return override;
  return preference === 'system' ? systemScheme : preference;
}

function update(): void {
  const next = resolve();
  if (next === active) return;
  active = next;
  for (const listener of listeners) listener();
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/** The scheme the app draws now. */
export function getActiveScheme(): ColorScheme {
  return active;
}

export function getThemePreference(): ThemePreference {
  return preference;
}

/**
 * Applies a preference at once. `remember` keeps it on this device (false when the value only
 * comes from the server and is stored by the caller anyway).
 */
export function setThemePreference(next: ThemePreference, { remember = true }: { remember?: boolean } = {}): void {
  if (!isThemePreference(next)) return;
  const changed = next !== preference;
  preference = next;
  if (remember) void AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => undefined);
  if (changed) {
    prefListeners.forEach((listener) => listener());
    update();
  }
}

/** Reads the remembered preference at start-up (before the first screen is drawn). */
export async function restoreSavedTheme(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    if (isThemePreference(saved)) setThemePreference(saved, { remember: false });
  } catch {
    // Storage unavailable: follow the system.
  }
}

/**
 * Forces a scheme whatever the preference (null: back to the preference). The signed-out screens
 * (welcome, sign-in, registration) are always drawn light. The ThemeProvider calls it while it
 * renders, so it does not notify listeners: the provider reads the new scheme in the same render
 * and re-mounts everything below it.
 */
export function setSchemeOverride(next: ColorScheme | null): void {
  override = next;
  active = resolve();
}

/** The system switched between light and dark (followed only for the `system` preference). */
export function setSystemScheme(scheme: ColorScheme | null | undefined): void {
  systemScheme = scheme === 'dark' ? 'dark' : 'light';
  update();
}

let appearanceSubscription: { remove: () => void } | null = null;

/** Starts following the system scheme (idempotent; the root layout calls it once). */
export function followSystemScheme(): () => void {
  if (!appearanceSubscription) {
    try {
      setSystemScheme(Appearance.getColorScheme());
      appearanceSubscription = Appearance.addChangeListener(({ colorScheme }) => setSystemScheme(colorScheme));
    } catch {
      appearanceSubscription = null;
    }
  }
  return () => {
    appearanceSubscription?.remove();
    appearanceSubscription = null;
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const prefListeners = new Set<() => void>();
function subscribePreference(listener: () => void): () => void {
  prefListeners.add(listener);
  return () => prefListeners.delete(listener);
}

const activeSnapshot = () => active;
const preferenceSnapshot = () => preference;

/** The active scheme; re-renders when it changes. */
export function useColorSchemeValue(): ColorScheme {
  return useSyncExternalStore(subscribe, activeSnapshot, activeSnapshot);
}

/** The person's choice (system / light / dark); re-renders when it changes. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribePreference, preferenceSnapshot, preferenceSnapshot);
}

/** Tests: back to the defaults. */
export function resetThemeForTests(): void {
  preference = 'system';
  override = null;
  systemScheme = 'light';
  update();
}
