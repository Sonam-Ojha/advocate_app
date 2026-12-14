import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateHome from '@/app/advocate/index';
import ClientLayout from '@/app/client/_layout';
import ClientHome from '@/app/client/index';
import type { AdvocateDashboardData, ClientDashboardData, DashboardModule, Widget } from '@/features/dashboard/types';
import type { Preferences } from '@/features/preferences/types';
import { SectionStack } from '@/navigation/SectionStack';
import * as deviceLayout from '@/navigation/deviceLayout';
import { makeUser, mockApi, requestBody, rootLayoutFor } from '@/test/utils';

/** JSON body of the first request with this method to a URL ending in `suffix`. */
function bodyOf(api: jest.Mock, method: string, suffix: string): Record<string, unknown> | undefined {
  const call = api.mock.calls.find(([url, init]) => String(url).endsWith(suffix) && (init as RequestInit | undefined)?.method === method);
  return call ? JSON.parse(String((call[1] as RequestInit).body)) : undefined;
}

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data });
const unavailable = <T,>(module: DashboardModule): Widget<T> => ({ status: 'unavailable', module, data: null });

function advocateData(): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: 'p-1', name: 'Verma Chambers', type: 'individual_practice', role: 'owner' },
    verification_status: 'verified',
    widgets: {
      cases: ready({
        total: 1,
        active: 1,
        pending: 0,
        closed: 0,
        recent: [{ uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', status: 'active' as const, next_hearing_date: null, clients: [] }],
      }),
      hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
      tasks: ready({ open: 0, due_today: 0, overdue: 0, urgent: 0, items: [] }),
      clients: ready({ total: 0, with_portal: 0, recent: [] }),
      documents: ready({ total: 0, this_week: 0, shared: 0, recent: [] }),
      fees: unavailable('billing'),
      court_tracker: unavailable('court_tracker'),
      legal_ai: unavailable('legal_ai'),
      messages: ready({ unread_total: 3, conversations: [{ uuid: 'conv-1', title: 'Ravi Kumar', type: 'direct', unread: 3 }] }),
      notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
      account_setup: { status: 'ready', module: null, data: { completed: 1, total: 1, items: [{ key: 'email', done: true }] } },
    },
    quick_actions: [],
    generated_at: '2026-12-11T09:00:00+00:00',
  } as unknown as AdvocateDashboardData;
}

const widget = (key: string, visible = true, available = true, reason: Preferences['dashboard']['widgets'][number]['reason'] = null) => ({ key, visible, available, module: null, reason });

function preferences(overrides: Partial<Preferences> = {}): Preferences {
  return {
    theme: 'system',
    font_size: 'default',
    dashboard: {
      widgets: [widget('active_cases'), widget('unread_messages'), widget('pending_fees', true, false, 'subscription'), widget('quick_actions'), widget('notifications', false)],
      is_default: false,
    },
    quick_actions: {
      selected: ['record_income', 'add_case_note', 'new_case'],
      catalogue: [
        { key: 'new_case', available: true, module: null, reason: null },
        { key: 'add_case_note', available: true, module: null, reason: null },
        { key: 'record_income', available: true, module: null, reason: null },
        { key: 'record_payment', available: false, module: null, reason: 'permission' },
        { key: 'new_message', available: true, module: null, reason: null },
      ],
      is_default: false,
    },
    onboarding: {
      role: 'advocate',
      steps: [],
      progress: { done: 0, total: 0 },
      dismissed_at: null,
      completed_at: '2026-12-10T09:00:00+00:00',
      seen_tips: ['intro', 'customize', 'search', 'ai_button', 'chat'],
    },
    ...overrides,
  } as Preferences;
}

function routes() {
  return {
    _layout: rootLayoutFor(makeUser(['advocate'])),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': AdvocateHome,
    'advocate/cases/_layout': SectionStack,
    'advocate/cases/index': () => <Text>cases-stub</Text>,
    'advocate/cases/new': () => <Text>new-case-stub</Text>,
    'advocate/cases/[uuid]': () => <Text>case-stub</Text>,
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': () => <Text>settings-stub</Text>,
    'advocate/settings/finance/entries/new': () => <Text>new-entry-stub</Text>,
    'advocate/chat/index': () => <Text>chat-stub</Text>,
  };
}

/** Widget cards in the order they are drawn. */
function drawnOrder(): string[] {
  return screen
    .getAllByTestId(/^widget-/)
    .map((node) => String(node.props.testID))
    .filter((id) => ['widget-cases', 'widget-unread_messages', 'widget-locked-pending_fees', 'widget-notifications'].includes(id) || id === 'quick-actions');
}

afterEach(() => jest.restoreAllMocks());

describe('dashboard customization', () => {
  it('draws widgets in the saved order, skips hidden ones and explains locked ones', async () => {
    // One column (a phone) so the drawing order is the saved order.
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(390, 844));
    mockApi({ 'GET /dashboard/advocate': ok(advocateData()), 'GET /account/preferences': ok(preferences()) });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await screen.findByTestId('dashboard-customize');

    expect(drawnOrder()).toEqual(['widget-cases', 'widget-unread_messages', 'widget-locked-pending_fees']);
    expect(screen.queryByTestId('widget-notifications')).toBeNull();
    const locked = screen.getByTestId('widget-locked-pending_fees');
    expect(within(locked).getByText('Not in your plan')).toBeTruthy();
    // Unread messages come from the dashboard payload.
    expect(within(screen.getByTestId('widget-unread_messages')).getByText('Ravi Kumar')).toBeTruthy();
  });

  it('moves, hides and saves the layout with PATCH /account/preferences', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(advocateData()),
      'GET /account/preferences': ok(preferences()),
      'PATCH /account/preferences': ok(preferences()),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await fireEvent.press(await screen.findByTestId('dashboard-customize'));
    expect(screen.getByTestId('dashboard-customizer')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('move-down-active_cases'));
    await fireEvent.press(screen.getByTestId('move-top-quick_actions'));
    await fireEvent(screen.getByTestId('toggle-unread_messages'), 'valueChange', false);
    await fireEvent(screen.getByTestId('toggle-notifications'), 'valueChange', true);
    // Quick actions: drop "Add case note", add "New message", move "New case" up.
    await fireEvent(screen.getByTestId('toggle-action-add_case_note'), 'valueChange', false);
    await fireEvent(screen.getByTestId('toggle-action-new_message'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('action-up-new_case'));
    await fireEvent.press(screen.getByTestId('customize-save'));

    await waitFor(() => expect(bodyOf(api, 'PATCH', '/account/preferences')).toBeTruthy());
    expect(bodyOf(api, 'PATCH', '/account/preferences')).toEqual({
      dashboard: {
        widgets: [
          { key: 'quick_actions', visible: true },
          { key: 'unread_messages', visible: false },
          { key: 'active_cases', visible: true },
          { key: 'pending_fees', visible: true },
          { key: 'notifications', visible: true },
        ],
      },
      quick_actions: { selected: ['new_case', 'record_income', 'new_message'] },
    });
    expect(await screen.findByText('Dashboard saved.')).toBeTruthy();
    expect(screen.queryByTestId('dashboard-customizer')).toBeNull();
  });

  it('resets the layout after confirmation', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(advocateData()),
      'GET /account/preferences': ok(preferences()),
      'POST /account/preferences/reset': ok(preferences({ dashboard: { widgets: [widget('notifications'), widget('active_cases')], is_default: true } })),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await fireEvent.press(await screen.findByTestId('dashboard-customize'));
    await fireEvent.press(screen.getByTestId('customize-reset'));
    expect(screen.getByText('Reset the dashboard layout?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('customize-reset-dialog-confirm'));

    await waitFor(() => expect(requestBody(api, '/account/preferences/reset')).toEqual({ section: 'dashboard' }));
    expect(await screen.findByText('Dashboard layout reset.')).toBeTruthy();
    const rows = screen.getAllByTestId(/^customize-widget-/).map((node) => node.props.testID);
    expect(rows).toEqual(['customize-widget-notifications', 'customize-widget-active_cases']);
  });

  it('cancels without saving', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(390, 844));
    const api = mockApi({ 'GET /dashboard/advocate': ok(advocateData()), 'GET /account/preferences': ok(preferences()) });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await fireEvent.press(await screen.findByTestId('dashboard-customize'));
    await fireEvent.press(screen.getByTestId('move-down-active_cases'));
    await fireEvent.press(screen.getByTestId('customize-cancel'));
    expect(drawnOrder()[0]).toBe('widget-cases');
    expect(api.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')).toBe(false);
  });
});

describe('quick actions', () => {
  it('follow the saved selection and order and open the right screens', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateData()), 'GET /account/preferences': ok(preferences()) });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    const card = await screen.findByTestId('quick-actions');
    expect(within(card).getAllByTestId(/^action-/).map((node) => node.props.testID)).toEqual(['action-record_income', 'action-add_case_note', 'action-new_case']);

    await fireEvent.press(screen.getByTestId('action-record_income'));
    expect(screen).toHavePathname('/advocate/settings/finance/entries/new');
    expect(screen).toHaveSearchParams({ direction: 'income' });
  });

  it('asks which case before adding a note', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateData()), 'GET /account/preferences': ok(preferences()) });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await fireEvent.press(await screen.findByTestId('action-add_case_note'));
    expect(screen.getByText('Add a note to which case?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('note-case-case-1'));
    expect(screen).toHavePathname('/advocate/cases/case-1');
    expect(screen).toHaveSearchParams({ uuid: 'case-1', tab: 'notes' });
  });

  it('shows an unavailable action disabled with its reason', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(advocateData()),
      'GET /account/preferences': ok(preferences({ quick_actions: { ...preferences().quick_actions, selected: ['record_payment', 'new_case'] } })),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    const tile = await screen.findByTestId('action-record_payment');
    expect(within(tile).getByText('No permission')).toBeTruthy();
    await fireEvent.press(tile);
    expect(screen).toHavePathname('/advocate');
  });

  it('falls back to the dashboard list without preferences', async () => {
    mockApi({
      'GET /dashboard/advocate': ok({ ...advocateData(), quick_actions: [{ key: 'new_case', available: true, module: null }] }),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    const card = await screen.findByTestId('quick-actions');
    expect(within(card).getAllByTestId(/^action-/)).toHaveLength(1);
    expect(screen.queryByTestId('dashboard-customize')).toBeNull();
  });
});

describe('client dashboard customization', () => {
  function clientData(): ClientDashboardData {
    return {
      user: { name: 'Ravi Kumar' },
      widgets: {
        cases: ready({ linked: true, total: 1, items: [] }),
        next_hearing: ready({ case: null }),
        case_status: ready({ active: 2, pending: 1, closed: 0 }),
        documents: ready({ total: 0, recent: [] }),
        advocate: ready({ items: [] }),
        payments: unavailable('billing'),
        notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
        account_setup: { status: 'ready', module: null, data: { completed: 0, total: 0, items: [] } },
      },
      generated_at: '2026-12-11T09:00:00+00:00',
    } as ClientDashboardData;
  }

  it('orders client widgets, draws the status chart and has no quick actions', async () => {
    mockApi({
      'GET /dashboard/client': ok(clientData()),
      'GET /account/preferences': ok(
        preferences({
          dashboard: { widgets: [widget('case_status'), widget('my_cases'), widget('next_hearing', false)], is_default: false },
          quick_actions: { selected: [], catalogue: [], is_default: true },
        }),
      ),
    });
    await renderRouter(
      {
        _layout: rootLayoutFor(makeUser(['client'])),
        'client/_layout': ClientLayout,
        'client/index': ClientHome,
      },
      { initialUrl: '/client' },
    );
    const chart = await screen.findByTestId('case-status-chart');
    expect(chart.props.accessibilityLabel).toMatch(/Active/);
    expect(screen.queryByTestId('widget-next_hearing')).toBeNull();
    expect(screen.queryByTestId('quick-actions')).toBeNull();

    await fireEvent.press(screen.getByTestId('dashboard-customize'));
    expect(screen.queryByTestId('customize-quick-actions')).toBeNull();
    expect(screen.getByTestId('customize-widget-case_status')).toBeTruthy();
  });
});
