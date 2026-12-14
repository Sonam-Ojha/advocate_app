/**
 * Crash reports (Phase 19, D9): the app sends its own crashes to `POST /client-errors` (public, throttled, open during maintenance)
 * from the top-level error boundary (`components/CrashBoundary`), React Native's global error handler and, where the runtime allows it,
 * unhandled promise rejections.
 *
 * Only the error's name, message and first stack frame, the route path (ids replaced), the platform and the app version are sent:
 * never a token, a user id or anything the user typed. At most 5 reports per app run, each error once. Reporting never throws and
 * never reports its own failures. Off in Jest unless a test turns it on (`setCrashReporterEnabled(true)`).
 */
import { Platform } from 'react-native';

import { apiUrl } from '@/lib/api/client';
import { appVersion } from '@/lib/api/platformGate';

export const MAX_CRASH_REPORTS = 5;

export interface CrashPayload {
  source: 'app';
  message: string;
  name?: string;
  stack?: string;
  route?: string;
  platform: 'android' | 'ios' | 'web';
  app_version?: string;
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;
interface ErrorUtilsLike {
  getGlobalHandler?: () => GlobalHandler | undefined;
  setGlobalHandler?: (handler: GlobalHandler) => void;
}
interface HermesLike {
  enablePromiseRejectionTracker?: (options: { allRejections: boolean; onUnhandled: (id: number, error: unknown) => void; onHandled?: () => void }) => void;
}

let enabled = process.env.NODE_ENV !== 'test';
let installed = false;
let sent = 0;
let reporting = false;
const seen = new Set<string>();
let route: string | null = null;

/** Tests only: turn reporting on or off. */
export function setCrashReporterEnabled(on: boolean): void {
  enabled = on;
}

/** Tests only: forget what was sent this run (count, de-duplication, route, installation). */
export function resetCrashReporter(): void {
  sent = 0;
  reporting = false;
  seen.clear();
  route = null;
  installed = false;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** The current screen path with ids replaced (`/advocate/cases/:id`); query strings are dropped. */
export function setCrashRoute(path: string | null): void {
  if (!path) {
    route = null;
    return;
  }
  route = path.split(/[?#]/)[0].replace(UUID, ':id').replace(/\d{3,}/g, ':n').slice(0, 300);
}

/** First line of the stack that names a code location (`at fn (file:1:2)` or `fn@file:1:2`). */
function firstFrame(stack: unknown): string | undefined {
  if (typeof stack !== 'string') return undefined;
  const frame = stack
    .split('\n')
    .map((line) => line.trim())
    .find((line) => /^at\s/.test(line) || /@.*:\d+/.test(line));
  return frame ? frame.slice(0, 500) : undefined;
}

function platform(): CrashPayload['platform'] {
  return Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : 'web';
}

/** The report for an error, or null for errors that are not crashes (API refusals and network failures are known to the server). */
export function crashPayload(error: unknown): CrashPayload | null {
  const err = error instanceof Error ? error : null;
  const name = err?.name ?? (typeof error === 'object' && error !== null && typeof (error as { name?: unknown }).name === 'string' ? String((error as { name: string }).name) : undefined);
  if (name === 'ApiError' || name === 'AbortError') return null;
  const rawMessage = err ? err.message : typeof error === 'string' ? error : typeof error === 'object' && error !== null && typeof (error as { message?: unknown }).message === 'string' ? (error as { message: string }).message : '';
  // The server cleans the text again; emails and long numbers never leave the device.
  const message = (rawMessage || name || 'Unknown error')
    .replace(/[^\s@]+@[^\s@]+/g, '[email]')
    .replace(/\+?\d[\d -]{5,}\d/g, '[number]')
    .slice(0, 2000);
  const payload: CrashPayload = { source: 'app', message, platform: platform() };
  if (name) payload.name = name.slice(0, 120);
  const stack = firstFrame(err?.stack ?? (error as { stack?: unknown } | null)?.stack);
  if (stack) payload.stack = stack;
  if (route) payload.route = route;
  const version = appVersion();
  if (version) payload.app_version = version;
  return payload;
}

/** Sends one crash report (throttled, de-duplicated). Never throws; a failed send is not reported again. */
export function reportCrash(error: unknown): void {
  if (!enabled || reporting) return;
  reporting = true;
  try {
    if (sent >= MAX_CRASH_REPORTS) return;
    const payload = crashPayload(error);
    if (!payload) return;
    const key = `${payload.name ?? ''}|${payload.message}|${payload.stack ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    sent += 1;
    // Plain fetch, not apiRequest: no token, no practice, and no sign-out or maintenance handling for this request.
    void Promise.resolve()
      .then(() =>
        fetch(apiUrl('/client-errors'), {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
      )
      .catch(() => undefined);
  } catch {
    // Reporting must never add a crash of its own.
  } finally {
    reporting = false;
  }
}

/**
 * Hooks the global handlers once: React Native's global error handler (the previous handler still runs, so a fatal error behaves as
 * before), unhandled promise rejections in release builds on Hermes (development keeps React Native's own warnings) and the browser's
 * `error` / `unhandledrejection` events on the web build. Nothing happens while reporting is off.
 */
export function installCrashReporter(): void {
  if (!enabled || installed) return;
  installed = true;
  try {
    const scope = globalThis as unknown as { ErrorUtils?: ErrorUtilsLike; HermesInternal?: HermesLike; __DEV__?: boolean };
    const utils = scope.ErrorUtils;
    if (utils?.setGlobalHandler) {
      const previous = utils.getGlobalHandler?.();
      utils.setGlobalHandler((error, isFatal) => {
        reportCrash(error);
        previous?.(error, isFatal);
      });
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('error', (event) => reportCrash((event as ErrorEvent).error ?? (event as ErrorEvent).message));
      window.addEventListener('unhandledrejection', (event) => reportCrash((event as PromiseRejectionEvent).reason));
    } else if (!scope.__DEV__ && scope.HermesInternal?.enablePromiseRejectionTracker) {
      scope.HermesInternal.enablePromiseRejectionTracker({ allRejections: true, onUnhandled: (_id, error) => reportCrash(error), onHandled: () => undefined });
    }
  } catch {
    // A runtime without these hooks: the error boundary still reports.
  }
}
