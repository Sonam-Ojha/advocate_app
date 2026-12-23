import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import ChambersHome from '@/app/advocate/settings/chambers/index';
import SettingsLayout from '@/app/advocate/settings/_layout';
import SettingsIndex from '@/app/advocate/settings/index';
import ClientLayout from '@/app/client/_layout';
import ClientSettings from '@/app/client/profile';
import AdvocateProfile from '@/app/advocate/profile';
import { SectionStack } from '@/navigation/SectionStack';
import type { AuthUser } from '@/features/auth/types';
import i18n from '@/lib/i18n';
import { makeUser, rootLayoutFor } from '@/test/utils';

type Result = { status?: number; body: unknown } | undefined;
type Handler = (request: { method: string; path: string; body: Record<string, unknown> | undefined }) => Result;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) => ({ status, body: { success: false, code, message, ...extra } });

/** Stubs fetch with the test's handler; other requests (devices, preferences…) fail like an unreachable server. */
function mockApi(handler: Handler): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const result = handler({ method, path, body });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const posts = (mock: jest.Mock, path: string) =>
  mock.mock.calls.filter(([input, init]) => (init as RequestInit | undefined)?.method === 'POST' && new URL(String(input)).pathname.endsWith(path));

function stub(label: string) {
  function Stub() {
    return <Text>{label}</Text>;
  }
  return Stub;
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': stub('welcome-stub'),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': stub('dashboard-stub'),
    'advocate/cases': stub('cases'),
    'advocate/hearings': stub('hearings'),
    'advocate/clients': stub('clients'),
    'advocate/documents': stub('documents'),
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': SettingsIndex,
    'advocate/profile/_layout': SectionStack,
    'advocate/profile/index': AdvocateProfile,
    'advocate/settings/chambers/index': ChambersHome,
    'client/_layout': ClientLayout,
    'client/index': stub('client-dashboard'),
    'client/cases': stub('my-cases'),
    'client/documents': stub('my-documents'),
    'client/settings/_layout': SectionStack,
    'client/profile/_layout': SectionStack,
    'client/profile/index': ClientSettings,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', email: 'asha@example.com', ...overrides });
const open = (url: string, user: AuthUser) => renderRouter(routes(user), { initialUrl: url });

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('email verification in Settings', () => {
  it('sends a code, explains a missing mail provider, shows the development code and verifies', async () => {
    const user = advocate();
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/account/email/verification') {
        return ok({ delivery: 'pending_provider', expires_at: '2026-12-09T10:10:00+00:00', resend_after: 60, test_code: '482913' });
      }
      if (method === 'POST' && path === '/account/email/verify') {
        return ok({ user: { ...user, email_verified_at: '2026-12-09T10:01:00+00:00' } });
      }
      return undefined;
    });
    await open('/advocate/profile', user);

    const box = within(await screen.findByTestId('email-verification'));
    expect(box.getByTestId('email-verification-status')).toHaveTextContent('Not verified');
    expect(box.getByLabelText(/Verify asha@example.com with a one-time code/)).toBeTruthy();

    await fireEvent.press(box.getByTestId('email-send-code'));
    expect(await screen.findByTestId('email-code-pending')).toHaveTextContent(/Email delivery is not set up/);
    expect(screen.getByTestId('email-test-code')).toHaveTextContent(/Development only.*Test code: 482913/);
    expect(screen.getByTestId('email-send-code')).toHaveTextContent('Send a new code');

    expect(screen.getByTestId('email-verify')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('email-code-input'), '48 29-13');
    await fireEvent.press(screen.getByTestId('email-verify'));
    await waitFor(() => expect(posts(mock, '/account/email/verify')).toHaveLength(1));
    expect(JSON.parse(String((posts(mock, '/account/email/verify')[0][1] as RequestInit).body))).toEqual({ code: '482913' });

    expect(await screen.findByText('Your email address is verified.')).toBeTruthy();
    expect(screen.getByTestId('email-verification-status')).toHaveTextContent('Verified');
    expect(screen.queryByTestId('email-send-code')).toBeNull();
  });

  it('confirms a sent email without a development code', async () => {
    mockApi(({ method, path }) =>
      method === 'POST' && path === '/account/email/verification' ? ok({ delivery: 'sent', expires_at: '2026-12-09T10:10:00+00:00', resend_after: 60 }) : undefined,
    );
    await open('/advocate/profile', advocate());
    await fireEvent.press(await screen.findByTestId('email-send-code'));
    expect(await screen.findByTestId('email-code-sent')).toHaveTextContent('We sent a code to asha@example.com. Enter it below.');
    expect(screen.queryByTestId('email-test-code')).toBeNull();
  });

  it('explains the resend wait and the hourly limit', async () => {
    let attempt = 0;
    mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/account/email/verification') {
        attempt += 1;
        return attempt === 1
          ? fail(429, 'email_code_cooldown', 'Wait', { meta: { retry_after: 42 } })
          : fail(429, 'email_code_limit', 'Too many');
      }
      return undefined;
    });
    await open('/advocate/profile', advocate());
    await fireEvent.press(await screen.findByTestId('email-send-code'));
    expect(await screen.findByTestId('email-send-error')).toHaveTextContent('Wait 42 seconds before asking for a new code.');
    await fireEvent.press(screen.getByTestId('email-send-code'));
    await waitFor(() => expect(screen.getByTestId('email-send-error')).toHaveTextContent('Too many codes requested. Try again in an hour.'));
  });

  it('shows a wrong code next to the field', async () => {
    mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/account/email/verification') return ok({ delivery: 'sent', expires_at: '2026-12-09T10:10:00+00:00', resend_after: 60 });
      if (method === 'POST' && path === '/account/email/verify') {
        return fail(422, 'validation_failed', 'The given data was invalid.', { errors: { code: ['The code is incorrect.'] } });
      }
      return undefined;
    });
    await open('/client/profile', makeUser(['client'], { email: 'ravi@example.com' }));
    await fireEvent.press(await screen.findByTestId('email-send-code'));
    await fireEvent.changeText(await screen.findByTestId('email-code-input'), '111111');
    await fireEvent.press(screen.getByTestId('email-verify'));
    expect(await screen.findByText('The code is incorrect.')).toBeTruthy();
    expect(screen.getByTestId('email-verification-status')).toHaveTextContent('Not verified');
  });

  it('shows a verified email without the code controls', async () => {
    mockApi(() => undefined);
    await open('/advocate/profile', advocate({ email_verified_at: '2026-12-01T10:00:00+00:00' }));
    expect(await screen.findByTestId('email-verification-status')).toHaveTextContent('Verified');
    expect(screen.queryByTestId('email-send-code')).toBeNull();
  });

  it('shows nothing to verify without an email', async () => {
    mockApi(() => undefined);
    await open('/advocate/profile', advocate({ email: null }));
    expect(await screen.findByTestId('profile-section')).toBeTruthy();
    expect(screen.queryByTestId('email-verification')).toBeNull();
  });
});

describe('chamber invitations and email verification', () => {
  it('explains that invitations to the email appear after verifying it, with a link to Settings', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/chamber-invitations' ? ok({ items: [], email_verification_needed: true }) : undefined));
    await open('/advocate/settings/chambers', advocate());

    const hint = within(await screen.findByTestId('email-verification-needed'));
    expect(hint.getByText('Verify your email to see invitations sent to it.')).toBeTruthy();
    await fireEvent.press(hint.getByTestId('verify-email-link'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings'));
  });

  it('shows no hint once the email is verified', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/chamber-invitations' ? ok({ items: [], email_verification_needed: false }) : undefined));
    await open('/advocate/settings/chambers', advocate({ email_verified_at: '2026-12-01T10:00:00+00:00' }));
    expect(await screen.findByText('No invitations waiting.')).toBeTruthy();
    expect(screen.queryByTestId('email-verification-needed')).toBeNull();
  });
});
