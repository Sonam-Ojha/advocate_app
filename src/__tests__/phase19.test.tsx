/**
 * Phase 19 (app): signed-in devices with website sessions, upload limits from `config.app.uploads`, the crash reporter and the links
 * of the security notices.
 */
import { act, fireEvent as rntlFireEvent, render, renderHook, screen as rntlScreen, waitFor as rntlWaitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { type ReactNode, useState } from 'react';
import { Platform, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AdvocateSettingsScreen from '@/app/advocate/settings/sign-in';
import ClientSettingsScreen from '@/app/client/settings/sign-in';
import { CrashBoundary } from '@/components/CrashBoundary';
import type { AuthUser } from '@/features/auth/types';
import { Composer } from '@/features/chat/Composer';
import { splitByUploadLimit } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { notificationHref } from '@/features/notifications/push';
import { useNotificationInbox } from '@/features/shell/notifications';
import { AttachmentPicker } from '@/features/support/components';
import { ApiError, setAuthToken } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import {
  installCrashReporter,
  MAX_CRASH_REPORTS,
  reportCrash,
  resetCrashReporter,
  setCrashReporterEnabled,
  setCrashRoute,
} from '@/lib/crashReporter';
import { AppProviders } from '@/providers/AppProviders';
import { makeUser, mockApiHandler, requestsTo, rootLayoutFor, testQueryClient, type ApiHandler } from '@/test/utils';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { version: '2.3.1', extra: {} };
    },
  },
}));

const DocumentPicker = jest.requireMock('expo-document-picker') as {
  getDocumentAsync: jest.Mock;
};

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const MB = 1024 * 1024;
const WEB_UUID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

function config(uploads: Record<string, number>) {
  return ok({
    branding: {
      app_name: 'Workspace',
      company_name: 'Company',
      support_email: null,
      website_url: null,
      logo_url: null,
    },
    auth: {
      email_password_enabled: true,
      mobile_otp_enabled: true,
      advocate_self_registration: true,
      advocate_verification_required: false,
      otp_length: 6,
      otp_resend_seconds: 30,
      otp_test_mode: false,
      password_min_length: 8,
    },
    features: {},
    app: {
      maintenance: {
        enabled: false,
        message: { en: null, hi: null },
        ends_at: null,
      },
      versions: {
        android: { minimum: null, latest: null, store_url: null },
        ios: { minimum: null, latest: null, store_url: null },
        message: { en: null, hi: null },
      },
      registration: { advocates: true, clients: true },
      support: {
        email: null,
        phone: null,
        whatsapp: null,
        hours: { en: null, hi: null },
      },
      uploads,
    },
  });
}

const device = (overrides: Record<string, unknown>) => ({
  id: '4',
  kind: 'app',
  name: 'Old tablet',
  network: null,
  last_used_at: '2026-12-01T10:00:00+00:00',
  created_at: null,
  expires_at: null,
  current: false,
  ...overrides,
});

function settingsRoutes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings': AdvocateSettingsScreen,
    'client/settings': ClientSettingsScreen,
  };
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => setAuthToken(null));

describe('account: signed-in devices (Phase 19)', () => {
  it('lists app sign-ins and website sessions for an advocate and ends each after confirming', async () => {
    let list = [
      device({ id: '3', name: 'Pixel 9', last_used_at: null, current: true }),
      device({ id: '4', name: 'Old tablet' }),
      device({
        id: WEB_UUID,
        kind: 'web',
        name: 'Chrome on Windows',
        network: '203.0.113.0/24',
        last_used_at: '2026-12-13T10:00:00+00:00',
      }),
    ];
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/devices') return ok(list);
      if (method === 'DELETE' && path === `/account/sessions/${WEB_UUID}`) {
        list = list.filter((item) => item.id !== WEB_UUID);
        return ok(null);
      }
      if (method === 'DELETE' && path === '/account/devices/4') {
        list = list.filter((item) => item.id !== '4');
        return ok(null);
      }
      return undefined;
    });
    await renderRouter(settingsRoutes(makeUser(['advocate'], { permissions: ['portal.advocate.access'] })), {
      initialUrl: '/advocate/settings',
    });

    const section = await screen.findByTestId('devices-section');
    expect(within(section).getByText('Signed-in devices')).toBeTruthy();
    const web = await within(section).findByTestId(`device-web-${WEB_UUID}`);
    expect(within(web).getByText('Chrome on Windows')).toBeTruthy();
    expect(within(web).getByText('Website')).toBeTruthy();
    expect(within(web).getByText('Network 203.0.113.0/24')).toBeTruthy();
    expect(within(screen.getByTestId('device-app-3')).getByText('This device')).toBeTruthy();
    expect(within(screen.getByTestId('device-app-4')).getByText('Mobile app')).toBeTruthy();
    expect(screen.queryByTestId('end-app-3')).toBeNull();
    expect(screen.getByTestId('sign-out-everywhere-note')).toHaveTextContent(/also ends your website sessions/);

    // A website session: asks first, then DELETE account/sessions/{uuid}.
    await fireEvent.press(screen.getByTestId(`end-web-${WEB_UUID}`));
    const dialog = screen.getByTestId('end-device-dialog');
    expect(within(dialog).getByText('Sign out Chrome on Windows?')).toBeTruthy();
    expect(within(dialog).getByText('This browser is signed out of the website on its next request.')).toBeTruthy();
    expect(requestsTo(api, 'DELETE', `/account/sessions/${WEB_UUID}`)).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('end-device-dialog-confirm'));
    await waitFor(() => expect(requestsTo(api, 'DELETE', `/account/sessions/${WEB_UUID}`)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Chrome on Windows')).toBeNull());
    expect(requestsTo(api, 'DELETE', `/account/devices/${WEB_UUID}`)).toHaveLength(0);

    // An app sign-in: DELETE account/devices/{id}.
    await fireEvent.press(screen.getByTestId('end-app-4'));
    expect(within(screen.getByTestId('end-device-dialog')).getByText('This phone or tablet will need to sign in again.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('end-device-dialog-confirm'));
    await waitFor(() => expect(requestsTo(api, 'DELETE', '/account/devices/4')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Old tablet')).toBeNull());
  });

  it('shows a client app sign-ins only, without any website wording', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/devices') {
        // The server returns no website sessions for clients; even if one came, it is not shown.
        return ok([
          device({ id: '8', name: 'Galaxy A15', current: true }),
          device({
            id: WEB_UUID,
            kind: 'web',
            name: 'Firefox on Linux',
            network: '198.51.100.0/24',
          }),
        ]);
      }
      return undefined;
    });
    await renderRouter(settingsRoutes(makeUser(['client'])), {
      initialUrl: '/client/settings',
    });

    const section = await screen.findByTestId('devices-section');
    expect(await within(section).findByText('Galaxy A15')).toBeTruthy();
    expect(within(section).getByText('Mobile app sign-ins')).toBeTruthy();
    expect(within(section).queryByText('Firefox on Linux')).toBeNull();
    expect(within(section).queryByText(/website|browser/i)).toBeNull();
    expect(screen.getByTestId('sign-out-everywhere-note')).not.toHaveTextContent(/website|browser/i);
  });
});

describe('upload limits (Phase 19, D6)', () => {
  function SupportHarness() {
    const [files, setFiles] = useState<PickedFile[]>([]);
    return <AttachmentPicker files={files} onChange={setFiles} max={3} maxMb={10} testID="ticket-files" />;
  }

  const providers = (children: React.ReactNode) => (
    <AppProviders queryClient={testQueryClient()} initialUser={makeUser(['client'])}>
      {children}
    </AppProviders>
  );

  const configApi =
    (uploads: Record<string, number>): ApiHandler =>
    ({ method, path }) =>
      method === 'GET' && path === '/config' ? config(uploads) : undefined;

  it('shows the support limit from the config and refuses a larger file with a message', async () => {
    mockApiHandler(
      configApi({
        support: 2,
        documents: 25,
        chat: 25,
        photo: 5,
        verification: 10,
      }),
    );
    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: 'file:///big.pdf',
          name: 'big.pdf',
          mimeType: 'application/pdf',
          size: 3 * MB,
        },
        {
          uri: 'file:///small.pdf',
          name: 'small.pdf',
          mimeType: 'application/pdf',
          size: 1000,
        },
      ],
    });
    await render(providers(<SupportHarness />));

    expect(await rntlScreen.findByText('Up to 3 images or PDFs, 2 MB each at most.')).toBeTruthy();
    await rntlFireEvent.press(rntlScreen.getByTestId('ticket-files-documents'));
    expect(await rntlScreen.findByText('small.pdf')).toBeTruthy();
    expect(rntlScreen.queryByText('big.pdf')).toBeNull();
    expect(rntlScreen.getByTestId('ticket-files-too-large')).toHaveTextContent(
      '"big.pdf" is larger than 2 MB, the most allowed here. Choose a smaller file.',
    );
  });

  it('shows the chat limit beside the attachment picker and keeps an oversized file out', async () => {
    mockApiHandler(configApi({ chat: 1 }));
    DocumentPicker.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: 'file:///scan.pdf',
          name: 'scan.pdf',
          mimeType: 'application/pdf',
          size: 2 * MB,
        },
      ],
    });
    await render(
      providers(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 0, left: 0, right: 0, bottom: 0 },
          }}
        >
          <Composer
            maxLength={4000}
            maxFiles={5}
            maxMb={25}
            voiceMaxSeconds={300}
            replyTo={null}
            onCancelReply={jest.fn()}
            editing={null}
            onCancelEdit={jest.fn()}
            onSubmit={jest.fn()}
            onTyping={jest.fn()}
          />
        </SafeAreaProvider>,
      ),
    );

    await rntlFireEvent.press(rntlScreen.getByTestId('attach'));
    await rntlWaitFor(() => expect(rntlScreen.getByTestId('chat-upload-limit')).toHaveTextContent('Up to 1 MB per file.'));
    await rntlFireEvent.press(rntlScreen.getByTestId('attach-documents'));
    await rntlWaitFor(() => expect(rntlScreen.getByTestId('composer-notice')).toHaveTextContent(/"scan.pdf" is larger than 1 MB/));
    expect(rntlScreen.queryByText('scan.pdf')).toBeNull();
  });

  it('falls back to the feature limit and lets files of unknown size through (the server decides)', () => {
    const files: PickedFile[] = [
      { uri: 'a', name: 'a.pdf', mimeType: 'application/pdf', size: 6 * MB },
      { uri: 'b', name: 'b.pdf', mimeType: 'application/pdf', size: null },
      { uri: 'c', name: 'c.pdf', mimeType: 'application/pdf', size: 5 * MB },
    ];
    const { accepted, tooLarge } = splitByUploadLimit(files, 5);
    expect(accepted.map((file) => file.name)).toEqual(['b.pdf', 'c.pdf']);
    expect(tooLarge.map((file) => file.name)).toEqual(['a.pdf']);
    expect(splitByUploadLimit(files, null).tooLarge).toEqual([]);
  });
});

describe('crash reporter (Phase 19, D9)', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    resetCrashReporter();
    setCrashReporterEnabled(true);
    fetchMock = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 202,
        json: () => Promise.resolve({ success: true, data: { received: true } }),
      }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    setCrashReporterEnabled(false);
    resetCrashReporter();
    jest.restoreAllMocks();
  });

  const reports = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/client-errors'));
  const sentBodies = () => reports().map(([, init]) => JSON.parse(String((init as RequestInit).body)));

  it('sends the message, the first stack frame, the route without ids, the platform and the app version only', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    setAuthToken('1|lw_secret');
    setCrashRoute(`/advocate/cases/${WEB_UUID}?tab=notes`);
    const error = new TypeError('Cannot read x of undefined for asha@example.com +91 98765 43210');
    error.stack = 'TypeError: Cannot read x\n    at CaseScreen (app.bundle:10:20)\n    at render (app.bundle:30:5)';
    reportCrash(error);

    await rntlWaitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/client-errors$/);
    expect(init.method).toBe('POST');
    expect(JSON.stringify(init.headers)).not.toMatch(/Authorization|lw_secret/);
    expect(sentBodies()[0]).toEqual({
      source: 'app',
      message: 'Cannot read x of undefined for [email] [number]',
      name: 'TypeError',
      stack: 'at CaseScreen (app.bundle:10:20)',
      route: '/advocate/cases/:id',
      platform: 'android',
      app_version: '2.3.1',
    });
  });

  it('sends each error once and at most five per app run', async () => {
    // The same error thrown from the same place twice is one report.
    const crash = (message: string) => new Error(message);
    reportCrash(crash('same'));
    reportCrash(crash('same'));
    for (let index = 0; index < 8; index += 1) reportCrash(crash(`crash ${index}`));
    await rntlWaitFor(() => expect(reports()).toHaveLength(MAX_CRASH_REPORTS));
    await Promise.resolve();
    expect(reports()).toHaveLength(MAX_CRASH_REPORTS);
    expect(sentBodies().map((body) => body.message)).toEqual(['same', 'crash 0', 'crash 1', 'crash 2', 'crash 3']);
  });

  it('never throws, skips API refusals and sends nothing while turned off', async () => {
    global.fetch = jest.fn(() => {
      throw new Error('fetch exploded');
    }) as unknown as typeof fetch;
    expect(() => reportCrash(new Error('first'))).not.toThrow();
    expect(() => reportCrash(null)).not.toThrow();
    expect(() => reportCrash({ weird: true })).not.toThrow();
    expect(() => reportCrash(Object.create(null))).not.toThrow();
    await Promise.resolve();

    global.fetch = fetchMock as unknown as typeof fetch;
    reportCrash(new ApiError('Forbidden', 403, 'permission_denied'));
    setCrashReporterEnabled(false);
    reportCrash(new Error('while off'));
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("chains React Native's global handler", async () => {
    const scope = globalThis as unknown as { ErrorUtils?: unknown };
    const original = scope.ErrorUtils;
    const previous = jest.fn();
    let handler: ((error: unknown, isFatal?: boolean) => void) | undefined;
    scope.ErrorUtils = {
      getGlobalHandler: () => previous,
      setGlobalHandler: (next: typeof handler) => (handler = next),
    };
    try {
      installCrashReporter();
      const error = new Error('fatal boom');
      handler?.(error, true);
      expect(previous).toHaveBeenCalledWith(error, true);
      await rntlWaitFor(() =>
        expect(sentBodies()[0]).toMatchObject({
          source: 'app',
          message: 'fatal boom',
        }),
      );
    } finally {
      scope.ErrorUtils = original;
    }
  });

  it('reports a screen that throws from the error boundary and lets the user try again', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let broken = true;
    function Fragile() {
      if (broken) throw new Error('render failed');
      return <Text>screen-ok</Text>;
    }
    await render(
      <AppProviders queryClient={testQueryClient()} initialUser={null}>
        <CrashBoundary>
          <Fragile />
        </CrashBoundary>
      </AppProviders>,
    );
    expect(rntlScreen.getByTestId('crash-notice')).toHaveTextContent(/Something went wrong/);
    await rntlWaitFor(() =>
      expect(sentBodies()[0]).toMatchObject({
        message: 'render failed',
        name: 'Error',
      }),
    );

    broken = false;
    await rntlFireEvent.press(rntlScreen.getByTestId('crash-retry'));
    expect(rntlScreen.getByText('screen-ok')).toBeTruthy();
  });
});

describe('security notices (Phase 19, D4)', () => {
  it('open the account screen with its devices', () => {
    expect(notificationHref({ type: 'account_security' }, 'advocate')).toBe('/advocate/settings');
    expect(notificationHref({ type: 'account_security' }, 'client')).toBe('/client/settings');
    expect(notificationHref({ kind: 'security_new_sign_in', device: 'Chrome on Windows' }, 'advocate')).toBe('/advocate/settings');
    expect(notificationHref({ kind: 'security_failed_attempts' }, 'client')).toBe('/client/settings');
    // Console alerts for admins lead to the web console only.
    expect(notificationHref({ type: 'security_alert', alert: 'al-1' }, 'advocate')).toBeNull();
  });
});

describe('notification inbox language (Phase 19 live check)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('fetches the translated titles again when the language changes', async () => {
    const languages: string[] = [];
    const fetchMock = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/notifications') {
        return { body: { success: true, data: [], meta: { unread_count: 0 } } };
      }
      return undefined;
    });
    fetchMock.mockImplementationOnce((input: string, init?: RequestInit) => {
      languages.push(new Headers(init?.headers).get('Accept-Language') ?? '');
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data: [], meta: { unread_count: 0 } }) } as Response);
    });
    const queryClient = testQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    await renderHook(() => useNotificationInbox(), { wrapper });
    await rntlWaitFor(() => expect(requestsTo(fetchMock, 'GET', '/account/notifications')).toHaveLength(1));

    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    await rntlWaitFor(() => expect(requestsTo(fetchMock, 'GET', '/account/notifications')).toHaveLength(2));
    const last = requestsTo(fetchMock, 'GET', '/account/notifications')[1];
    expect(new Headers(last.init?.headers).get('Accept-Language')).toBe('hi');
    expect(languages[0]).toBe('en');
  });
});
