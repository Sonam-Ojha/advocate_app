import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateSettingsScreen from '@/app/advocate/settings/notification-settings';
import ClientLayout from '@/app/client/_layout';
import ClientSettingsScreen from '@/app/client/settings/notification-settings';
import type { AuthUser } from '@/features/auth/types';
import type { ReminderSettingsData } from '@/features/hearings/types';
import type { NotificationDelivery, NotificationPreferences } from '@/features/notifications/types';
import type { Paginated } from '@/features/practice/types';
import { makeUser, pickValue, rootLayoutFor } from '@/test/utils';

type Handler = (request: { method: string; path: string; body: unknown }) => { status?: number; body: unknown } | undefined;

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

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const lastBody = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(calls(mock, method, path).at(-1)!.init?.body));

const preferences = (pushEnabled = true): NotificationPreferences => ({
  categories: [
    {
      key: 'hearing_reminders',
      channels: [
        { channel: 'in_app', enabled: true, available: true, locked: true },
        { channel: 'push', enabled: pushEnabled, available: true, locked: false },
        { channel: 'sms', enabled: false, available: false, locked: false },
      ],
    },
    {
      key: 'hearing_updates',
      channels: [
        { channel: 'in_app', enabled: true, available: true, locked: true },
        { channel: 'push', enabled: true, available: true, locked: false },
      ],
    },
  ],
});

const delivery = (overrides: Partial<NotificationDelivery>): NotificationDelivery => ({
  uuid: 'delivery-1',
  category: 'hearing_reminders',
  kind: 'hearing_reminder',
  title: 'Hearing tomorrow: Sharma v. State of UP',
  channel: 'push',
  provider: 'expo',
  status: 'sent',
  error_code: null,
  created_at: '2026-12-07T09:00:00+00:00',
  sent_at: '2026-12-07T09:00:01+00:00',
  delivered_at: null,
  failed_at: null,
  ...overrides,
});

const deliveries = (items: NotificationDelivery[]): Paginated<NotificationDelivery> => ({
  items,
  pagination: { page: 1, per_page: 10, total: items.length, last_page: 1 },
});

const reminderSettings = (overrides: Partial<ReminderSettingsData> = {}): ReminderSettingsData => ({
  settings: { advocate_days: [7, 1], client_days: [1], send_time: '08:00', client_reminders: true, customized: true, timezone: 'Asia/Kolkata' },
  defaults: { advocate_days: [7, 1], client_days: [1], send_time: '08:00', client_reminders: true },
  limits: { max_offsets: 5, max_days_before: 30 },
  can_edit: true,
  ...overrides,
});

interface Api {
  prefs?: NotificationPreferences;
  history?: NotificationDelivery[];
  settings?: ReminderSettingsData;
}

/** Settings screen API: devices, preferences, delivery history and reminder settings. */
function mockSettingsApi({ prefs = preferences(), history = [], settings = reminderSettings() }: Api = {}) {
  return mockApi(({ method, path, body }) => {
    if (path === '/account/devices') return ok([]);
    if (path === '/account/notification-preferences') {
      if (method === 'GET') return ok(prefs);
      const change = body as { categories: Record<string, Record<string, boolean>> };
      return ok({
        categories: prefs.categories.map((category) => ({
          ...category,
          channels: category.channels.map((channel) => ({ ...channel, enabled: change.categories[category.key]?.[channel.channel] ?? channel.enabled })),
        })),
      });
    }
    if (path === '/account/notification-deliveries') return ok(deliveries(history));
    if (path === '/reminder-settings') {
      if (method === 'GET') return ok(settings);
      if (method === 'PUT') return ok({ ...settings, settings: { ...settings.settings, ...(body as object), customized: true } });
      if (method === 'DELETE') return ok({ ...settings, settings: { ...settings.settings, ...settings.defaults, customized: false } });
    }
    return undefined;
  });
}

const routes = {
  _layout: rootLayoutFor(null),
  'advocate/_layout': AdvocateLayout,
  'advocate/index': () => <Text>advocate-home</Text>,
  'advocate/settings': AdvocateSettingsScreen,
  'client/_layout': ClientLayout,
  'client/index': () => <Text>client-home</Text>,
  'client/settings': ClientSettingsScreen,
};

async function renderSettings(user: AuthUser) {
  const area = user.roles.includes('client') ? 'client' : 'advocate';
  await renderRouter({ ...routes, _layout: rootLayoutFor(user) }, { initialUrl: `/${area}/settings` });
}

describe('notification preferences', () => {
  it('saves one switch at a time and keeps locked / unavailable channels disabled', async () => {
    const fetchMock = mockSettingsApi();
    await renderSettings(makeUser(['advocate']));

    const push = await screen.findByTestId('pref-hearing_reminders-push');
    expect(push.props.value).toBe(true);
    expect(screen.getByTestId('pref-hearing_reminders-in_app').props.disabled).toBe(true);
    expect(screen.getByTestId('pref-hearing_reminders-sms').props.disabled).toBe(true);
    expect(screen.getByTestId('pref-hearing_reminders-sms').props.value).toBe(false);
    const reminders = within(screen.getByTestId('preferences-hearing_reminders'));
    expect(reminders.getByText('Always on')).toBeTruthy();
    expect(reminders.getByText('Not available yet on this service.')).toBeTruthy();
    expect(screen.getByLabelText('Push notification for Hearing reminders')).toBeTruthy();

    await fireEvent(push, 'valueChange', false);
    await waitFor(() =>
      expect(lastBody(fetchMock, 'PUT', '/account/notification-preferences')).toEqual({ categories: { hearing_reminders: { push: false } } }),
    );
    await waitFor(() => expect(screen.getByTestId('pref-hearing_reminders-push').props.value).toBe(false));
    // The other category is untouched.
    expect(screen.getByTestId('pref-hearing_updates-push').props.value).toBe(true);
  });

  it('lists delivery history and explains test-mode deliveries', async () => {
    mockSettingsApi({
      history: [
        delivery({ uuid: 'd-1', status: 'logged', channel: 'sms', provider: 'log' }),
        delivery({ uuid: 'd-2', status: 'failed', error_code: 'DeviceNotRegistered', sent_at: null, failed_at: '2026-12-07T09:00:02+00:00' }),
      ],
    });
    await renderSettings(makeUser(['client']));

    const logged = within(await screen.findByTestId('delivery-d-1'));
    expect(logged.getByText('Hearing tomorrow: Sharma v. State of UP')).toBeTruthy();
    expect(logged.getByText('Test mode (not sent)')).toBeTruthy();
    expect(logged.getByText('SMS')).toBeTruthy();
    expect(screen.getByTestId('logged-note')).toBeTruthy();
    expect(within(screen.getByTestId('delivery-d-2')).getByText(/DeviceNotRegistered|no longer/i)).toBeTruthy();
  });

  it('shows an empty history without the test-mode note', async () => {
    mockSettingsApi();
    await renderSettings(makeUser(['client']));
    expect(await screen.findByText('Nothing sent yet.')).toBeTruthy();
    expect(screen.queryByTestId('logged-note')).toBeNull();
  });
});

describe('reminder settings', () => {
  it('is only shown to advocates', async () => {
    const fetchMock = mockSettingsApi();
    await renderSettings(makeUser(['client']));
    await screen.findByTestId('notification-preferences');
    expect(screen.queryByTestId('reminder-settings')).toBeNull();
    expect(calls(fetchMock, 'GET', '/reminder-settings')).toHaveLength(0);
  });

  it('edits the days, client reminders and send time and saves all four fields', async () => {
    const fetchMock = mockSettingsApi();
    await renderSettings(makeUser(['advocate']));

    const advocateDays = within(await screen.findByTestId('advocate-days'));
    expect(advocateDays.getByText('7 days before')).toBeTruthy();
    expect(advocateDays.getByText('1 day before')).toBeTruthy();

    // Remove "7 days", then step the picker to 3 days and add it.
    await fireEvent.press(advocateDays.getByRole('button', { name: 'Remove 7 days before' }));
    expect(advocateDays.queryByText('7 days before')).toBeNull();
    // The stepper starts at the first free day (2 now that 1 is taken).
    await fireEvent.press(advocateDays.getByRole('button', { name: 'One day more' }));
    await fireEvent.press(advocateDays.getByRole('button', { name: 'Add 3 days before' }));
    expect(advocateDays.getAllByText('3 days before')).toHaveLength(1);
    // The stepper moves on to the next free day.
    expect(advocateDays.getByRole('button', { name: 'Add 4 days before' })).toBeTruthy();

    await fireEvent(screen.getByTestId('client-reminders'), 'valueChange', false);
    expect(screen.queryByTestId('client-days')).toBeNull();

    await pickValue('Send at', '09:30', 'time');
    await fireEvent.press(screen.getByTestId('save-reminders'));

    await waitFor(() =>
      expect(lastBody(fetchMock, 'PUT', '/reminder-settings')).toEqual({ advocate_days: [1, 3], client_days: [1], send_time: '09:30', client_reminders: false }),
    );
    expect(await screen.findByText('Reminder settings saved. Upcoming reminders were re-planned.')).toBeTruthy();
  });

  it('resets customized settings to the defaults after confirming', async () => {
    const fetchMock = mockSettingsApi();
    await renderSettings(makeUser(['advocate']));

    await fireEvent.press(await screen.findByRole('button', { name: 'Reset to defaults' }));
    expect(screen.getByText('Go back to the defaults (advocates: 7 days before, 1 day before; clients: 1 day before; at 8:00 am)?')).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Reset to defaults' });
    await fireEvent.press(buttons[buttons.length - 1]);

    await waitFor(() => expect(calls(fetchMock, 'DELETE', '/reminder-settings')).toHaveLength(1));
    expect(await screen.findByText('Using the defaults')).toBeTruthy();
  });

  it('is read-only for members who cannot edit', async () => {
    mockSettingsApi({ settings: reminderSettings({ can_edit: false, settings: { ...reminderSettings().settings, client_reminders: false } }) });
    await renderSettings(makeUser(['advocate']));

    expect(await screen.findByTestId('reminder-read-only')).toBeTruthy();
    const section = within(screen.getByTestId('reminder-settings'));
    expect(section.getByText('7 days before, 1 day before')).toBeTruthy();
    expect(section.getByText('Off')).toBeTruthy();
    expect(screen.queryByTestId('save-reminders')).toBeNull();
    expect(section.queryByRole('button', { name: 'Reset to defaults' })).toBeNull();
  });
});
