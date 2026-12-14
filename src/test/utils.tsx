import { QueryClient } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';

import type { AuthUser, Role } from '@/features/auth/types';
import { AppProviders } from '@/providers/AppProviders';

export function makeUser(roles: Role[], overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    uuid: '00000000-0000-4000-8000-000000000001',
    name: 'Test User',
    email: 'test@example.com',
    phone: '+910000000000',
    email_verified_at: null,
    phone_verified_at: '2026-12-08T00:00:00+00:00',
    locale: 'en',
    status: 'active',
    has_password: true,
    roles,
    permissions: [],
    advocate_profile: roles.includes('advocate')
      ? { enrollment_number: null, bar_council: null, verification_status: 'unverified' }
      : null,
    last_login_at: null,
    created_at: null,
    ...overrides,
  };
}

export function testQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

/** Root layout for renderRouter that injects providers and a signed-in user. */
export function rootLayoutFor(user: AuthUser | null) {
  const client = testQueryClient();
  return function TestRootLayout() {
    return (
      <AppProviders queryClient={client} initialUser={user}>
        <Slot />
      </AppProviders>
    );
  };
}

/**
 * Stubs fetch. Keys are URL suffixes (e.g. '/health'); unmatched URLs reject
 * like an unreachable server.
 */
export function mockFetchRoutes(routes: Record<string, unknown>, status = 200): jest.Mock {
  const mock = jest.fn((url: string) => {
    const key = Object.keys(routes).find((suffix) => url.endsWith(suffix));
    if (!key) return Promise.reject(new Error(`Unmocked request: ${url}`));
    return Promise.resolve({
      ok: status < 400,
      status,
      json: () => Promise.resolve(routes[key]),
    } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

type MockResponse = { status?: number; body: unknown };

/**
 * Stubs fetch with per-route status. Keys are URL suffixes, optionally
 * prefixed with a method ('POST /auth/login'). Unmatched URLs reject.
 */
export function mockApi(routes: Record<string, MockResponse>): jest.Mock {
  const mock = jest.fn((url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const key =
      Object.keys(routes).find((k) => k.includes(' ') && k.split(' ')[0] === method && url.endsWith(k.split(' ')[1])) ??
      Object.keys(routes).find((k) => !k.includes(' ') && url.endsWith(k));
    if (!key) return Promise.reject(new Error(`Unmocked request: ${method} ${url}`));
    const { status = 200, body } = routes[key];
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

/** JSON body of the first request whose URL ends with `suffix`. */
export function requestBody(mock: jest.Mock, suffix: string): Record<string, unknown> {
  const call = mock.mock.calls.find(([url]) => String(url).endsWith(suffix));
  if (!call) throw new Error(`No request to ${suffix}`);
  return JSON.parse(String((call[1] as RequestInit).body));
}

/**
 * Picks a value in a DateField / TimeField: opens the field, "types" the value
 * into the mocked native picker (see setup.ts) and closes it with Done.
 */
export async function pickValue(label: string | RegExp, value: string, mode: 'date' | 'time' = 'date'): Promise<void> {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  await fireEvent.changeText(screen.getByTestId(`${mode}-picker`), value);
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
}

export type ApiHandler = (request: { method: string; path: string; search: URLSearchParams; body: unknown }) => MockResponse | undefined;

/**
 * Stubs fetch by API path (`/support/tickets`, without `/api/v1`). JSON bodies are parsed; multipart bodies stay FormData.
 * Requests the handler does not answer reject like an unreachable server.
 */
export function mockApiHandler(handler: ApiHandler): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
    const result = handler({ method, path, search: url.searchParams, body });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

/** Requests of `mock` with this method whose path ends with `path`. */
export function requestsTo(mock: jest.Mock, method: string, path: string): { url: URL; init: RequestInit | undefined }[] {
  return mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
}

/** Failure envelope of the API (`{success:false, message, code}`), with a status. */
export function apiFailure(status: number, code: string, message = 'Server text', errors?: Record<string, string[]>): MockResponse {
  return { status, body: { success: false, message, code, ...(errors ? { errors } : {}) } };
}

/**
 * Records the values appended to multipart forms (Jest's FormData turns React Native file descriptors into strings).
 * Call in beforeEach; returns the live list of `[key, value]` pairs.
 */
export function recordFormData(): [string, unknown][] {
  const appended: [string, unknown][] = [];
  const original = FormData.prototype.append;
  jest.spyOn(FormData.prototype, 'append').mockImplementation(function (this: FormData, key: string, value: unknown, ...rest: unknown[]) {
    appended.push([key, value]);
    return (original as (...args: unknown[]) => void).call(this, key, value, ...rest);
  });
  return appended;
}
