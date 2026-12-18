import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Linking, Platform } from 'react-native';

import AuthLayout from '@/app/(auth)/_layout';
import RegisterScreen from '@/app/(auth)/register';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import type { AuthUser } from '@/features/auth/types';
import { PlatformGate } from '@/features/platform/PlatformGate';
import { apiRequest } from '@/lib/api/client';
import { appVersionHeaders, compareVersions } from '@/lib/api/platformGate';
import i18n from '@/lib/i18n';
import { SectionStack } from '@/navigation/SectionStack';
import { AppProviders } from '@/providers/AppProviders';
import { makeUser, mockApiHandler, requestsTo, testQueryClient } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });

let mockVersion: string | undefined = '1.2.0';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { version: mockVersion, extra: {} };
    },
  },
}));

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });

function setVersion(version: string | undefined, os: 'ios' | 'android' | 'web' = 'android') {
  mockVersion = version;
  jest.replaceProperty(Platform, 'OS', os);
}

function config(app: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return ok({
    branding: { app_name: 'Workspace', company_name: 'Company', support_email: null, website_url: null, logo_url: null },
    auth: { email_password_enabled: true, mobile_otp_enabled: true, advocate_self_registration: true, advocate_verification_required: false, otp_length: 6, otp_resend_seconds: 30, otp_test_mode: false, password_min_length: 8 },
    features: {},
    app: {
      maintenance: { enabled: false, message: { en: null, hi: null }, ends_at: null },
      versions: { android: { minimum: null, latest: null, store_url: null }, ios: { minimum: null, latest: null, store_url: null }, message: { en: null, hi: null } },
      registration: { advocates: true, clients: true },
      support: { email: null, phone: null, whatsapp: null, hours: { en: null, hi: null } },
      ...app,
    },
    ...extra,
  });
}

/** Root layout with the platform gate over the app, as in `app/_layout.tsx`. */
function gatedLayout(user: AuthUser | null) {
  const client = testQueryClient();
  return function GatedLayout() {
    return (
      <AppProviders queryClient={client} initialUser={user} overlay={<PlatformGate />}>
        <Slot />
      </AppProviders>
    );
  };
}

function Home() {
  return (
    <Screen testID="home">
      <Text>home-screen</Text>
    </Screen>
  );
}

function routes(user: AuthUser | null) {
  return {
    _layout: gatedLayout(user),
    '(auth)/_layout': AuthLayout,
    '(auth)/register': RegisterScreen,
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': Home,
  };
}

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('app version', () => {
  it('compares versions part by part', () => {
    expect(compareVersions('1.4', '1.4.0')).toBe(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.2', '1.2.1')).toBe(-1);
  });

  it('sends its version and platform on a phone, and nothing on the web build', async () => {
    setVersion('1.2.0', 'android');
    const api = mockApiHandler(() => ok({ ok: true }));
    await apiRequest('/health');
    const headers = new Headers(requestsTo(api, 'GET', '/health')[0].init?.headers);
    expect(headers.get('X-App-Version')).toBe('1.2.0');
    expect(headers.get('X-App-Platform')).toBe('android');

    setVersion('1.2.0', 'web');
    expect(appVersionHeaders()).toEqual({});
    setVersion('dev-build', 'ios');
    expect(appVersionHeaders()).toEqual({});
  });
});

describe('platform gate', () => {
  it('covers the app during maintenance with the message in the reader’s language, and checks again', async () => {
    setVersion('1.2.0');
    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    let maintenance = true;
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/config') {
        return config({ maintenance: { enabled: maintenance, message: { en: 'Upgrading the servers.', hi: 'सर्वर अपग्रेड हो रहे हैं।' }, ends_at: null } });
      }
      return undefined;
    });
    await renderRouter(routes(makeUser(['advocate'], { permissions: ['portal.advocate.access'], locale: 'hi' })), { initialUrl: '/advocate/settings' });
    const gate = await screen.findByTestId('maintenance-screen');
    expect(within(gate).getByText('सर्वर अपग्रेड हो रहे हैं।')).toBeTruthy();

    maintenance = false;
    await fireEvent.press(within(gate).getByTestId('platform-gate-check'));
    await waitFor(() => expect(screen.queryByTestId('maintenance-screen')).toBeNull());
    expect(requestsTo(api, 'GET', '/config').length).toBeGreaterThan(1);
  });

  it('shows the maintenance screen when a request is refused for maintenance', async () => {
    setVersion('1.2.0');
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/config') return config();
      if (method === 'GET' && path === '/cases') return { status: 503, body: { success: false, code: 'maintenance', message: 'Back at 6 pm.', meta: { ends_at: null } } };
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings' });
    expect(await screen.findByText('home-screen')).toBeTruthy();
    // Maintenance starts while the app is open: the next request is refused.
    await act(async () => {
      await apiRequest('/cases').catch(() => undefined);
      jest.runOnlyPendingTimers();
    });
    const gate = await screen.findByTestId('maintenance-screen');
    expect(within(gate).getByText('Back at 6 pm.')).toBeTruthy();
  });

  it('asks an app below the minimum version to update and opens only the https store link', async () => {
    setVersion('1.2.0', 'android');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/config') {
        return config({ versions: { android: { minimum: '1.3', latest: '1.4', store_url: 'https://play.google.com/store/apps/details?id=test.app' }, ios: { minimum: null, latest: null, store_url: null }, message: { en: 'Please update to keep using the app.', hi: null } } });
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings' });
    const gate = await screen.findByTestId('update-required');
    expect(within(gate).getByText('Please update to keep using the app.')).toBeTruthy();
    await fireEvent.press(within(gate).getByTestId('platform-gate-store'));
    expect(open).toHaveBeenCalledWith('https://play.google.com/store/apps/details?id=test.app');
  });

  it('offers an optional update above the screens when a newer version exists, until dismissed', async () => {
    setVersion('1.4.0', 'ios');
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/config') {
        return config({ versions: { ios: { minimum: '1.0', latest: '1.5', store_url: 'http://insecure.example' }, android: { minimum: null, latest: null, store_url: null }, message: { en: null, hi: null } } });
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings' });
    expect(await screen.findByTestId('update-banner')).toBeTruthy();
    expect(screen.queryByTestId('update-required')).toBeNull();
    // Not https: no store button.
    expect(screen.queryByTestId('update-banner-store')).toBeNull();
    await fireEvent.press(screen.getByTestId('update-banner-dismiss'));
    expect(screen.queryByTestId('update-banner')).toBeNull();
  });
});

describe('registration switches', () => {
  it('closes advocate sign-up when the switch is off, but an invited client can still register', async () => {
    const fetchMock = mockApiHandler(({ method, path }) => (method === 'GET' && path === '/config' ? config({ registration: { advocates: false, clients: false } }) : undefined));
    await renderRouter(routes(null), { initialUrl: '/register' });
    expect(await screen.findByTestId('registration-closed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send code' })).toBeNull();

    await fireEvent.press(screen.getByTestId('invited-client-link'));
    expect(await screen.findByTestId('invitation-field')).toBeTruthy();
    // Without an invitation link nothing is sent.
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Rao');
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Paste the invitation link your advocate sent you.')).toBeTruthy();
    // A pasted text that is not a link is refused before sending, too.
    await fireEvent.changeText(screen.getByTestId('invitation-field'), 'hello');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/does not look like an invitation link/)).toBeTruthy();
    expect(requestsTo(fetchMock, 'POST', '/auth/otp/send')).toHaveLength(0);
  });

  it('offers advocate sign-up only; a client needs an invitation link even when client sign-up is switched on', async () => {
    const fetchMock = mockApiHandler(({ method, path }) => (method === 'GET' && path === '/config' ? config({ registration: { advocates: true, clients: true } }) : undefined));
    await renderRouter(routes(null), { initialUrl: '/register' });
    expect(await screen.findByTestId('invited-client-link')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'A client' })).toBeNull();
    expect(screen.queryByTestId('invitation-field')).toBeNull();
    expect(screen.queryByLabelText('Full name')).toBeNull();

    await fireEvent.press(screen.getByTestId('invited-client-link'));
    expect(await screen.findByTestId('invited-client-notice')).toBeTruthy();
    expect(screen.getByText(/Paste the link your advocate sent you/)).toBeTruthy();
    expect(screen.getByLabelText('Full name')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Rao');
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Paste the invitation link your advocate sent you.')).toBeTruthy();
    expect(requestsTo(fetchMock, 'POST', '/auth/otp/send')).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('advocate-signup-link'));
    expect(await screen.findByTestId('invited-client-link')).toBeTruthy();
  });

  it('registers an invited client with the token from the pasted link', async () => {
    const fetchMock = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/config') return config({ registration: { advocates: true, clients: false } });
      if (method === 'POST' && path === '/auth/register/email') return { status: 422, body: { success: false, message: 'Not here', code: 'invitation_mismatch' } };
      return undefined;
    });
    await renderRouter(routes(null), { initialUrl: '/register?invitation=https%3A%2F%2Fexample.test%2Finvite%2FAb12Cd34Ef56Gh78Ij90Kl12Mn34Op56Qr78St90Uv12Wx34' });
    expect(await screen.findByTestId('invited-client-notice')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Email' }));
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Rao');
    await fireEvent.changeText(screen.getByLabelText('Email address'), 'asha@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'long-enough-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'long-enough-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(requestsTo(fetchMock, 'POST', '/auth/register/email')).toHaveLength(1));
    const body = JSON.parse(String(requestsTo(fetchMock, 'POST', '/auth/register/email')[0].init?.body));
    expect(body).toMatchObject({ role: 'client', invitation_token: 'Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56Qr78St90Uv12Wx34', email: 'asha@example.test' });
    // The server's refusal (another contact) is shown.
    expect(await screen.findByText('Not here')).toBeTruthy();
  });
});
