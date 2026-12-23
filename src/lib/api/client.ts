import { env } from '@/config/env';
import i18n from '@/lib/i18n';

import { appVersionHeaders, reportPlatformRefusal } from './platformGate';
import { getSelectedPractice, markSelectedPracticeLost } from './practiceSelection';
import type { ApiEnvelope } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: Record<string, string[]>;
  /** Extra details, e.g. `{ permission }` for 403 `permission_denied` (Phase 08). */
  readonly meta?: Record<string, unknown>;

  constructor(message: string, status: number, code: string, errors?: Record<string, string[]>, meta?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.meta = meta;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  version?: string;
  /** Sanctum personal access token (mobile uses bearer tokens, not cookies). */
  token?: string | null;
}

/**
 * Development only: Fast Refresh runs this module again when a file it imports changes (a locale file, say),
 * which reset the token to null while the screens stayed signed in, so every request went out without it
 * and failed with 401 until a reload (2026-12-22). The token is kept on `globalThis` to survive that.
 */
const devState =
  process.env.NODE_ENV === 'development'
    ? ((globalThis as { __lwApiToken?: { token: string | null } }).__lwApiToken ??= { token: null })
    : null;

let currentToken: string | null = devState?.token ?? null;
let onUnauthorized: (() => void) | null = null;
let onPracticeUnavailable: (() => void) | null = null;
let onSubscriptionRefusal: (() => void) | null = null;

/** Token used for every request (set by the AuthProvider after sign-in). */
export function setAuthToken(token: string | null): void {
  currentToken = token;
  if (devState) devState.token = token;
}

/** Token of the signed-in user, for requests that cannot go through apiRequest (file downloads). */
export function getAuthToken(): string | null {
  return currentToken;
}

/** Called when the API rejects the current token (expired or revoked). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/**
 * Called after the API refused the selected practice (403 `practice_unavailable`):
 * the selection is already cleared; the handler refreshes the practice data.
 */
export function setPracticeUnavailableHandler(handler: (() => void) | null): void {
  onPracticeUnavailable = handler;
}

/** 402 codes of the subscription middleware (Phase 11, docs/SUBSCRIPTIONS.md). */
const SUBSCRIPTION_REFUSALS = ['subscription_read_only', 'feature_not_in_plan', 'plan_limit_reached'];

/**
 * Called after the API refused a request because of the advocate's
 * subscription (402): the handler reloads the access state so the banner
 * and the subscription screens show what the server now says.
 */
export function setSubscriptionRefusalHandler(handler: (() => void) | null): void {
  onSubscriptionRefusal = handler;
}

/**
 * Bearer token and selected practice for requests that cannot go through
 * apiRequest (native file downloads, protected images).
 */
export function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (currentToken) headers.Authorization = `Bearer ${currentToken}`;
  const practice = getSelectedPractice();
  if (practice) headers['X-Practice'] = practice;
  // Phase 18 (D5): the app's version, so the server can ask an old app to update.
  Object.assign(headers, appVersionHeaders());
  return headers;
}

/**
 * Error for a failed response. Two Phase 08 codes get a message in the UI
 * language here, so every form shows the same text: `permission_denied`
 * (names the missing permission) and `practice_unavailable` (which also
 * clears the selected practice so the next requests use the default one).
 */
function failureError(
  failure: { message?: string; code?: string; errors?: Record<string, string[]>; meta?: Record<string, unknown> } | null,
  status: number,
  practice: string | null,
): ApiError {
  const code = failure?.code ?? 'http_error';
  let message = failure?.message ?? `HTTP ${status}`;
  if (status === 403 && code === 'permission_denied') {
    const permission = typeof failure?.meta?.permission === 'string' ? failure.meta.permission : null;
    message = permission
      ? i18n.t('chambers.errors.permissionDeniedNamed', { permission: i18n.t(`chambers.permissions.${permission}.label`, { defaultValue: permission }) })
      : i18n.t('chambers.errors.permissionDenied');
  }
  if (status === 403 && code === 'practice_unavailable') {
    message = i18n.t('chambers.errors.practiceUnavailable');
    // Only when this request named the practice that is still selected (not an older one already replaced).
    if (practice && practice === getSelectedPractice()) {
      markSelectedPracticeLost();
      onPracticeUnavailable?.();
    }
  }
  if (status === 402 && SUBSCRIPTION_REFUSALS.includes(code)) onSubscriptionRefusal?.();
  // Phase 18: maintenance mode (503) and an app below the minimum version (426) cover the app with their screen.
  reportPlatformRefusal(status, code, failure?.message, failure?.meta);
  return new ApiError(message, status, code, failure?.errors, failure?.meta);
}

/**
 * ApiError for a failed response read outside apiRequest (streamed Legal AI
 * answers, Phase 10): same messages, 401 and `practice_unavailable` handling.
 * `practice` is the practice the request named (X-Practice).
 */
export function envelopeError(json: unknown, status: number, practice: string | null): ApiError {
  const failure =
    json && typeof json === 'object' && (json as { success?: unknown }).success === false
      ? (json as { message?: string; code?: string; errors?: Record<string, string[]>; meta?: Record<string, unknown> })
      : null;
  if (status === 401 && currentToken) onUnauthorized?.();
  return failureError(failure, status, practice);
}

export function apiUrl(path: string, version: string = env.apiVersion): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${env.apiBaseUrl}/api/${version}${clean}`;
}

/**
 * Fetch wrapper for the LegalWorkspace API. Mirrors the web client but
 * authenticates with a Sanctum bearer token instead of cookies (no CSRF).
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, version, token: explicitToken, headers, ...init } = options;
  const token = explicitToken === undefined ? currentToken : explicitToken;
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  requestHeaders.set('Accept-Language', i18n.language || env.defaultLocale);
  if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
  const practice = getSelectedPractice();
  if (practice) requestHeaders.set('X-Practice', practice);
  for (const [name, value] of Object.entries(appVersionHeaders())) requestHeaders.set(name, value);

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(apiUrl(path, version), { ...init, headers: requestHeaders, body: payload });
  } catch (cause) {
    throw new ApiError(cause instanceof Error ? cause.message : 'Network error', 0, 'network_error');
  }

  const json = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!json || json.success !== true) {
    if (response.status === 401 && token && token === currentToken) onUnauthorized?.();
    const failure = json && json.success === false ? json : null;
    throw failureError(failure, response.status, practice);
  }

  return json.data;
}

/**
 * Like apiRequest, but returns the whole envelope (`data`, `message`, `meta`), e.g. the
 * notification list with `meta.unread_count` (Phase 14). Same errors as apiRequest.
 */
export async function apiEnvelope<T>(path: string, options: RequestOptions = {}): Promise<{ data: T; message: string | null; meta: Record<string, unknown> }> {
  const { body, version, token: explicitToken, headers, ...init } = options;
  const token = explicitToken === undefined ? currentToken : explicitToken;
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  requestHeaders.set('Accept-Language', i18n.language || env.defaultLocale);
  if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
  const practice = getSelectedPractice();
  if (practice) requestHeaders.set('X-Practice', practice);
  for (const [name, value] of Object.entries(appVersionHeaders())) requestHeaders.set(name, value);
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
    payload = JSON.stringify(body);
  }
  let response: Response;
  try {
    response = await fetch(apiUrl(path, version), { ...init, headers: requestHeaders, body: payload });
  } catch (cause) {
    throw new ApiError(cause instanceof Error ? cause.message : 'Network error', 0, 'network_error');
  }
  const json = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!json || json.success !== true) {
    if (response.status === 401 && token && token === currentToken) onUnauthorized?.();
    throw failureError(json && json.success === false ? json : null, response.status, practice);
  }
  return { data: json.data, message: json.message ?? null, meta: json.meta ?? {} };
}

/**
 * Fetches a protected file (document preview / download) as a blob with the
 * bearer token. Used on the web; native builds download to the app's private
 * cache instead (features/documents/files.ts). Errors come back in the JSON
 * envelope and are thrown as ApiError.
 */
export async function apiBlob(path: string): Promise<Blob> {
  const headers = new Headers({ Accept: '*/*', 'Accept-Language': i18n.language || env.defaultLocale, ...authHeaders() });
  const practice = getSelectedPractice();
  let response: Response;
  try {
    response = await fetch(apiUrl(path), { headers });
  } catch (cause) {
    throw new ApiError(cause instanceof Error ? cause.message : 'Network error', 0, 'network_error');
  }
  if (!response.ok) {
    const json = (await response.json().catch(() => null)) as ApiEnvelope<unknown> | null;
    const failure = json && json.success === false ? json : null;
    throw failureError(failure, response.status, practice);
  }
  return response.blob();
}
