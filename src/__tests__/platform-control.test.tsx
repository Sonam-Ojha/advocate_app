import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Linking, Platform } from 'react-native';

import AuthLayout from '@/app/(auth)/_layout';
import RegisterScreen from '@/app/(auth)/register';
import AdvocateFeatureBoard from '@/app/advocate/settings/feature-board';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { DashboardAnnouncements } from '@/features/announcements/components';
import type { Announcement } from '@/features/announcements/types';
import type { AuthUser } from '@/features/auth/types';
import type { BoardItem } from '@/features/featureBoard/types';
import { PlatformGate } from '@/features/platform/PlatformGate';
import { accountLinks } from '@/features/shell/AccountLinks';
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
      <DashboardAnnouncements role="advocate" />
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
    'advocate/settings/feature-board': AdvocateFeatureBoard,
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

const item = (overrides: Partial<BoardItem> = {}): BoardItem => ({
  uuid: 'fr-1',
  title: 'Hearing reminders on WhatsApp',
  description: 'Get your reminders as WhatsApp messages.',
  status: 'open',
  coming_soon: false,
  expected: null,
  votes: 4,
  voted: false,
  votable: true,
  released_at: null,
  ...overrides,
});

describe('feature board', () => {
  it('is linked from More for advocates and clients', () => {
    const t = (key: string) => key;
    expect(accountLinks('advocate', t).map((link) => link.key)).toContain('feature-board');
    expect(accountLinks('client', t).find((link) => link.key === 'feature-board')?.href).toBe('/client/settings/feature-board');
  });

  it('shows coming soon and votes on a request', async () => {
    let voted = false;
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/feature-board') {
        return ok({
          items: [item({ voted, votes: voted ? 5 : 4 })],
          pagination: { page: 1, per_page: 20, total: 1, last_page: 1 },
          coming_soon: [item({ uuid: 'fr-2', title: 'Case diary export', status: 'planned', coming_soon: true, expected: '2027-03', votable: false })],
          feature_labels: {},
        });
      }
      if (method === 'POST' && path === '/feature-board/fr-1/vote') {
        voted = true;
        return ok(item({ voted: true, votes: 5 }));
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/feature-board' });
    const soon = await screen.findByTestId('coming-soon');
    expect(within(soon).getByText('Case diary export')).toBeTruthy();
    expect(within(soon).getByText('Expected March 2027')).toBeTruthy();
    expect(screen.getByTestId('board-votes-fr-1')).toHaveTextContent('4 votes');

    await fireEvent.press(screen.getByLabelText('Vote for Hearing reminders on WhatsApp'));
    await waitFor(() => expect(screen.getByTestId('board-votes-fr-1')).toHaveTextContent('5 votes'));
    expect(requestsTo(api, 'POST', '/feature-board/fr-1/vote')).toHaveLength(1);
    expect(screen.getByLabelText('Remove your vote for Hearing reminders on WhatsApp')).toBeTruthy();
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
    expect(await screen.findByTestId('advocate-only-note')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'A client' })).toBeNull();
    expect(screen.queryByTestId('invitation-field')).toBeNull();
    expect(screen.getByLabelText('Bar enrolment number')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('invited-client-link'));
    expect(await screen.findByTestId('invited-client-notice')).toBeTruthy();
    expect(screen.getByText(/Paste the link your advocate sent you/)).toBeTruthy();
    expect(screen.queryByLabelText('Bar enrolment number')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Rao');
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Paste the invitation link your advocate sent you.')).toBeTruthy();
    expect(requestsTo(fetchMock, 'POST', '/auth/otp/send')).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('advocate-signup-link'));
    expect(await screen.findByTestId('advocate-only-note')).toBeTruthy();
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

describe('announcement placements', () => {
  const news = (overrides: Partial<Announcement> = {}): Announcement => ({
    uuid: 'an-1',
    type: 'feature',
    type_label: 'New feature',
    priority: 'normal',
    title: 'Court tracker',
    body: 'Follow your court board live.',
    content_locale: 'en',
    starts_at: null,
    ends_at: null,
    published_at: '2026-12-10T10:00:00+00:00',
    requires_acknowledgement: false,
    dismissible: true,
    seen_at: null,
    acknowledged_at: null,
    placement: 'card',
    link: { url: 'https://example.test/court-tracker', label: 'Learn more' },
    ...overrides,
  });

  it('opens an unseen popup once, puts banners first and never links a promotion', async () => {
    setVersion(undefined);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/config') return config();
      if (method === 'GET' && path === '/announcements') {
        return ok({
          items: [
            news({ uuid: 'an-card', title: 'Card news', placement: 'card' }),
            news({ uuid: 'an-banner', title: 'Banner news', placement: 'banner', link: null }),
            news({ uuid: 'an-promo', title: 'Pro plan offer', type: 'promotion', type_label: 'Promotion', placement: 'popup', link: { url: 'https://example.test/pricing', label: 'See plans' } }),
          ],
        });
      }
      if (method === 'POST' && /^\/announcements\/an-[a-z]+\/seen$/.test(path)) return ok(news());
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings' });
    const list = await screen.findByTestId('dashboard-announcements');
    const cards = within(list).getAllByTestId(/^announcement-an-(card|banner)$/).map((node) => node.props.testID);
    expect(cards).toEqual(['announcement-an-banner', 'announcement-an-card']);

    const popup = await screen.findByTestId('announcement-popup');
    expect(within(popup).getByText('Follow your court board live.')).toBeTruthy();
    // A promotion never carries a link in the app (no outside payment pages, Phase 17 D9).
    expect(screen.queryByTestId('announcement-link-an-promo')).toBeNull();
    await fireEvent.press(screen.getByTestId('announcement-popup-done'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/announcements/an-promo/seen')).toHaveLength(1));

    await fireEvent.press(screen.getByTestId('announcement-link-an-card'));
    expect(open).toHaveBeenCalledWith('https://example.test/court-tracker');
  });
});
