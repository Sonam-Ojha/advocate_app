/**
 * Phase 18 (D4, D5): the app tells the server its version and platform on every request (`X-App-Version`, `X-App-Platform`), and
 * the server can refuse a request with 503 `maintenance` (maintenance mode) or 426 `update_required` (below the minimum version).
 * The API client reports those refusals here so the platform gate can cover the app at once, not only after the next `/config`.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type AppPlatform = 'android' | 'ios';

export type PlatformRefusal =
  | { kind: 'maintenance'; message: string | null; endsAt: string | null }
  | { kind: 'update'; message: string | null; storeUrl: string | null };

const VERSION = /^\d{1,4}(\.\d{1,4}){0,3}$/;

/** `android` / `ios` on a phone or tablet; null on the web build (the website has no version rule). */
export function appPlatform(): AppPlatform | null {
  return Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null;
}

/** The app's own version from the Expo config (`version` in app.config.ts), or null when it is not a plain version. */
export function appVersion(): string | null {
  const version = Constants.expoConfig?.version;
  return typeof version === 'string' && VERSION.test(version) ? version : null;
}

/** `-1` when a < b, `0` when equal, `1` when a > b (missing parts count as 0, so 1.4 = 1.4.0). */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference < 0 ? -1 : 1;
  }
  return 0;
}

/** The two headers, only on a phone or tablet with a known version. */
export function appVersionHeaders(): Record<string, string> {
  const platform = appPlatform();
  const version = appVersion();
  return platform && version ? { 'X-App-Version': version, 'X-App-Platform': platform } : {};
}

const listeners = new Set<(refusal: PlatformRefusal) => void>();

/** Reads a failed response for a platform refusal and tells the gate (after the failing request has settled). */
export function reportPlatformRefusal(status: number, code: string, message: string | undefined, meta: Record<string, unknown> | undefined): void {
  let refusal: PlatformRefusal | null = null;
  if (status === 503 && code === 'maintenance') {
    refusal = { kind: 'maintenance', message: message || null, endsAt: typeof meta?.ends_at === 'string' ? meta.ends_at : null };
  } else if (status === 426 && code === 'update_required') {
    refusal = { kind: 'update', message: message || null, storeUrl: typeof meta?.store_url === 'string' ? meta.store_url : null };
  }
  if (!refusal) return;
  const report = refusal;
  setTimeout(() => listeners.forEach((listener) => listener(report)), 0);
}

export function onPlatformRefusal(listener: (refusal: PlatformRefusal) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
