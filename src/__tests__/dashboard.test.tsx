import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateHome from '@/app/advocate/index';
import ClientLayout from '@/app/client/_layout';
import ClientHome from '@/app/client/index';
import Index from '@/app/index';
import type { AuthUser } from '@/features/auth/types';
import type { AdvocateDashboardData, ClientDashboardData, DashboardModule, Widget } from '@/features/dashboard/types';
import i18n from '@/lib/i18n';
import * as deviceLayout from '@/navigation/deviceLayout';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, mockApi, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T, meta?: Record<string, unknown>) => ({ body: { success: true, data, ...(meta ? { meta } : {}) } });
const unavailable = <T = Record<string, unknown>,>(module: DashboardModule): Widget<T> => ({ status: 'unavailable', module, data: null });
const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data });

/** A calendar date relative to the test's today (as the API reports it). */
function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function advocateDashboard(
  overrides: Partial<AdvocateDashboardData> = {},
  widgetOverrides: Partial<AdvocateDashboardData['widgets']> = {},
): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: 'p-1', name: 'Verma Chambers', type: 'chamber', role: 'owner' },
    verification_status: 'pending',
    widgets: {
      cases: ready({
        total: 3,
        active: 2,
        pending: 1,
        closed: 0,
        recent: [
          { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', status: 'active' as const, next_hearing_date: isoInDays(2), clients: ['Ravi Kumar'] },
        ],
      }),
      hearings: ready({
        today: 0,
        this_week: 1,
        overdue: 1,
        items: [
          {
            uuid: 'case-1',
            hearing_uuid: 'hearing-1',
            title: 'Sharma v. State of UP',
            case_number: 'Crl.A. 12/2026',
            court_name: 'District Court, Lucknow',
            courtroom: 'Court 4',
            purpose: 'Arguments',
            date: isoInDays(2),
            time: '10:30',
          },
        ],
      }),
      tasks: ready({
        open: 3,
        due_today: 1,
        overdue: 1,
        urgent: 2,
        items: [
          {
            uuid: 'task-1',
            title: 'File written statement',
            priority: 'urgent' as const,
            status: 'open' as const,
            due_date: isoInDays(-1),
            due_time: null,
            overdue: true,
            case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
          },
        ],
      }),
      clients: ready({ total: 4, with_portal: 1, recent: [{ uuid: 'client-1', name: 'Ravi Kumar', phone: '+919000000002', portal_status: 'linked' as const }] }),
      documents: ready({
        total: 5,
        this_week: 2,
        shared: 1,
        recent: [{ uuid: 'doc-1', title: 'Vakalatnama signed', category: 'vakalatnama', extension: 'pdf', case: { uuid: 'case-1', title: 'Sharma v. State of UP' }, created_at: '2026-12-08T09:00:00+00:00' }],
      }),
      chambers: ready({ invitations: [], memberships: [], current: null }),
      fees: unavailable('billing'),
      court_tracker: unavailable('court_tracker'),
      legal_ai: ready({
        available: true,
        reason: null,
        conversations: 2,
        requests_today: 3,
        daily_request_limit: 50,
        recent: [{ uuid: 'ai-1', title: 'Limitation for a money suit', last_message_at: '2026-12-08T09:00:00+00:00' }],
      }),
      notifications: {
        status: 'ready',
        module: null,
        data: {
          unread_count: 1,
          items: [
            {
              id: 'n-1',
              kind: 'account.welcome_advocate',
              title: 'Welcome to your practice workspace',
              body: 'Complete your profile.',
              read: false,
              created_at: '2026-12-08T09:00:00+00:00',
            },
          ],
        },
      },
      account_setup: {
        status: 'ready',
        module: null,
        data: {
          completed: 2,
          total: 4,
          items: [
            { key: 'email', done: true },
            { key: 'password', done: true },
            { key: 'enrollment_number', done: false },
            { key: 'bar_council', done: false },
          ],
        },
      },
      ...widgetOverrides,
    },
    quick_actions: [
      { key: 'edit_profile', available: true, module: null },
      { key: 'new_case', available: true, module: null },
      { key: 'add_client', available: true, module: null },
      { key: 'schedule_hearing', available: true, module: null },
      { key: 'add_task', available: true, module: null },
      { key: 'upload_document', available: true, module: null },
      { key: 'ask_legal_ai', available: true, module: null },
    ],
    generated_at: '2026-12-08T09:30:00+00:00',
    ...overrides,
  };
}

function clientDashboard(linked = true): ClientDashboardData {
  return {
    user: { name: 'Ravi Kumar' },
    widgets: {
      cases: ready(
        linked
          ? {
              linked: true,
              total: 1,
              items: [{ uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', status: 'active' as const, court_name: 'District Court', next_hearing_date: isoInDays(1) }],
            }
          : { linked: false, total: 0, items: [] },
      ),
      next_hearing: ready({
        case: linked
          ? {
              uuid: 'case-1',
              title: 'Sharma v. State of UP',
              case_number: 'Crl.A. 12/2026',
              court_name: 'District Court',
              courtroom: 'Court 4',
              purpose: 'Evidence',
              date: isoInDays(1),
              time: '10:30',
            }
          : null,
      }),
      case_status: ready(linked ? { active: 1, pending: 0, closed: 0 } : { active: 0, pending: 0, closed: 0 }),
      documents: ready(
        linked
          ? { total: 1, recent: [{ uuid: 'doc-1', title: 'Bail order', category: 'order', extension: 'pdf', case: { uuid: 'case-1', title: 'Sharma v. State of UP' }, updated_at: '2026-12-08T09:00:00+00:00' }] }
          : { total: 0, recent: [] },
      ),
      advocate: ready({ items: linked ? [{ name: 'Asha Verma', practice: 'Verma Chambers', phone: '+919000000001', email: null }] : [] }),
      payments: unavailable('billing'),
      notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
      account_setup: {
        status: 'ready',
        module: null,
        data: { completed: 1, total: 2, items: [{ key: 'email', done: false }, { key: 'password', done: true }] },
      },
    },
    generated_at: '2026-12-08T09:30:00+00:00',
  };
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    index: Index,
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': AdvocateHome,
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': () => <Text>advocate-settings</Text>,
    'advocate/settings/ai/index': () => <Text>ai-home-stub</Text>,
    'advocate/settings/ai/new': () => <Text>ai-new-stub</Text>,
    'advocate/settings/ai/[uuid]': () => <Text>ai-conversation-stub</Text>,
    'advocate/cases/_layout': SectionStack,
    'advocate/cases/index': () => <Text>cases-stub</Text>,
    'advocate/cases/new': () => <Text>new-case-stub</Text>,
    'advocate/clients/_layout': SectionStack,
    'advocate/clients/index': () => <Text>clients-stub</Text>,
    'advocate/clients/new': () => <Text>new-client-stub</Text>,
    'advocate/hearings/_layout': SectionStack,
    'advocate/hearings/index': () => <Text>hearings-stub</Text>,
    'advocate/hearings/new': () => <Text>new-hearing-stub</Text>,
    'advocate/hearings/[uuid]/index': () => <Text>hearing-detail-stub</Text>,
    'advocate/hearings/tasks/new': () => <Text>new-task-stub</Text>,
    'advocate/hearings/tasks/[uuid]': () => <Text>task-stub</Text>,
    'client/_layout': ClientLayout,
    'client/index': ClientHome,
    'client/settings': () => <Text>client-settings</Text>,
    'client/cases/_layout': SectionStack,
    'client/cases/index': () => <Text>my-cases-stub</Text>,
    'client/documents/_layout': SectionStack,
    'client/documents/index': () => <Text>documents-stub</Text>,
    'advocate/documents/_layout': SectionStack,
    'advocate/documents/index': () => <Text>advocate-documents-stub</Text>,
    'advocate/documents/new': () => <Text>new-document-stub</Text>,
  };
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('advocate dashboard', () => {
  it('shows real practice, profile and notification data', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });

    expect(await screen.findByText('Welcome, Asha Verma')).toBeTruthy();
    expect(screen.getByText(/Verma Chambers/)).toBeTruthy();
    expect(screen.getByTestId('verification-badge')).toHaveTextContent('Under review');
    expect(within(screen.getByTestId('widget-notifications')).getByText('Welcome to your practice workspace')).toBeTruthy();
    expect(within(screen.getByTestId('widget-account-setup')).getByText(/2 of 4/)).toBeTruthy();
  });

  it('shows modules that are not built yet as honest notices without figures', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    for (const key of ['fees', 'court_tracker']) {
      const widget = screen.getByTestId(`widget-${key}`);
      expect(within(widget).getByText('Coming in a later phase')).toBeTruthy();
      // No counts, amounts or other made-up figures inside a widget whose module does not exist.
      expect(within(widget).queryByText(/\d/)).toBeNull();
    }
  });

  it('shows real case, hearing and client figures from the API', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    const cases = screen.getByTestId('widget-cases');
    expect(within(cases).getByLabelText('Total: 3')).toBeTruthy();
    expect(within(cases).getByLabelText('Active: 2')).toBeTruthy();
    expect(within(cases).getByText('Sharma v. State of UP')).toBeTruthy();
    expect(within(cases).queryByText('Coming in a later phase')).toBeNull();

    const documents = screen.getByTestId('widget-documents');
    expect(within(documents).getByLabelText('Total: 5')).toBeTruthy();
    expect(within(documents).getByLabelText('Last 7 days: 2')).toBeTruthy();
    expect(within(documents).getByText('Vakalatnama signed')).toBeTruthy();
    expect(within(documents).queryByText('Coming in a later phase')).toBeNull();

    const hearings = screen.getByTestId('widget-hearings');
    expect(within(hearings).getByLabelText('Date passed: 1')).toBeTruthy();
    expect(within(hearings).getByText(/10:30 am · In 2 days/)).toBeTruthy();
    expect(within(hearings).getByText(/Court 4 · Arguments/)).toBeTruthy();

    const clients = screen.getByTestId('widget-clients');
    expect(within(clients).getByText('4 clients · 1 with portal access')).toBeTruthy();
    expect(within(clients).getByText('Portal active')).toBeTruthy();
  });

  it('renders the tasks widget with real figures and opens a task and a hearing', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    const tasks = screen.getByTestId('widget-tasks');
    expect(within(tasks).queryByText('Coming in a later phase')).toBeNull();
    expect(within(tasks).getByLabelText('Open: 3')).toBeTruthy();
    expect(within(tasks).getByLabelText('Today: 1')).toBeTruthy();
    expect(within(tasks).getByLabelText('Overdue: 1')).toBeTruthy();
    expect(within(tasks).getByLabelText('Urgent: 2')).toBeTruthy();
    expect(within(tasks).getByText('File written statement')).toBeTruthy();
    expect(within(tasks).getAllByText('Overdue').length).toBeGreaterThan(0);

    await fireEvent.press(within(tasks).getByTestId('dashboard-task-task-1'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/hearings/tasks/task-1'));
  });

  it('opens the hearing (not just the case) from the hearings widget', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    await fireEvent.press(within(screen.getByTestId('widget-hearings')).getByRole('link', { name: 'Sharma v. State of UP' }));
    await waitFor(() => expect(screen).toHavePathname('/advocate/hearings/hearing-1'));
  });

  it('opens the new task form from the quick actions', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    await fireEvent.press(screen.getByTestId('action-add_task'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/hearings/tasks/new'));
  });

  it('shows honest empty states when the practice has no cases or clients yet', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(
        advocateDashboard(
          {},
          {
            cases: ready({ total: 0, active: 0, pending: 0, closed: 0, recent: [] }),
            hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
            clients: ready({ total: 0, with_portal: 0, recent: [] }),
          },
        ),
      ),
    });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    expect(within(screen.getByTestId('widget-cases')).getByText('No cases yet. Create your first case from Quick actions.')).toBeTruthy();
    expect(within(screen.getByTestId('widget-hearings')).getByText('No upcoming hearing dates.')).toBeTruthy();
    expect(within(screen.getByTestId('widget-clients')).getByText('No clients yet. Add a client from Quick actions.')).toBeTruthy();
  });

  it('reports case modules as unavailable when the account has no practice', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(
        advocateDashboard({ practice: null }, { cases: unavailable('cases'), hearings: unavailable('hearings'), clients: unavailable('clients') }),
      ),
    });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    for (const key of ['cases', 'hearings', 'clients']) {
      const widget = screen.getByTestId(`widget-${key}`);
      expect(within(widget).getByText('Coming in a later phase')).toBeTruthy();
      expect(within(widget).queryByText(/\d/)).toBeNull();
    }
  });

  it('links quick actions that work and marks the rest as later phase', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    expect(screen.getByTestId('action-ask_legal_ai')).toBeEnabled();
    expect(screen.getByTestId('action-schedule_hearing')).toBeEnabled();
    expect(screen.getByTestId('action-add_task')).toBeEnabled();
    expect(screen.getByTestId('action-upload_document')).toBeEnabled();
    expect(screen.getByTestId('action-edit_profile')).toBeEnabled();
    expect(screen.getByTestId('action-new_case')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('action-new_case'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/cases/new'));
  });

  it('skips quick action keys this app version does not know instead of crashing', async () => {
    const data = advocateDashboard();
    data.quick_actions = [
      ...data.quick_actions,
      { key: 'brand_new_action' as never, available: true, module: null },
    ];
    mockApi({ 'GET /dashboard/advocate': ok(data) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    expect(screen.queryByTestId('action-brand_new_action')).toBeNull();
    expect(screen.getByTestId('action-add_task')).toBeEnabled();
    expect(within(screen.getByTestId('quick-actions')).getByText('Add task')).toBeTruthy();
  });

  it('opens Add client from the quick actions', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    await fireEvent.press(screen.getByTestId('action-add_client'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/clients/new'));
  });

  it('shows the Legal AI widget with real figures and opens a recent conversation', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    const ai = screen.getByTestId('widget-legal_ai');
    expect(within(ai).queryByText('Coming in a later phase')).toBeNull();
    expect(within(ai).getByLabelText('Conversations: 2')).toBeTruthy();
    expect(within(ai).getByLabelText('Requests today: 3')).toBeTruthy();
    expect(within(ai).getByText('Daily limit: 50 requests')).toBeTruthy();
    await fireEvent.press(within(ai).getByTestId('widget-ai-ai-1'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/ai/ai-1'));
  });

  it('opens a new Legal AI conversation from the quick action', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    await fireEvent.press(screen.getByTestId('action-ask_legal_ai'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/ai/new'));
  });

  it('explains why Legal AI cannot answer and offers the notice to confirm', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(
        advocateDashboard(
          {},
          {
            legal_ai: ready({ available: false, reason: 'consent_required' as const, conversations: 0, requests_today: 0, daily_request_limit: null, recent: [] }),
          },
        ),
      ),
    });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    const ai = within(screen.getByTestId('widget-legal_ai'));
    expect(ai.getByText('Confirm the notice about external AI providers to start asking questions.')).toBeTruthy();
    expect(ai.getByText('No daily limit')).toBeTruthy();
    expect(ai.getByText('No conversations yet. Ask your first question.')).toBeTruthy();
    await fireEvent.press(ai.getByTestId('widget-ask-legal-ai'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/ai'));
  });

  it('keeps Ask Legal AI disabled when the assistant is not available to the account', async () => {
    const data = advocateDashboard({}, { legal_ai: unavailable('legal_ai') });
    data.quick_actions = data.quick_actions.map((action) => (action.key === 'ask_legal_ai' ? { ...action, available: false, module: 'legal_ai' } : action));
    mockApi({ 'GET /dashboard/advocate': ok(data) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    expect(screen.getByTestId('action-ask_legal_ai')).toBeDisabled();
    const ai = within(screen.getByTestId('widget-legal_ai'));
    expect(ai.getByText('The Legal AI assistant is not available for your account on this platform.')).toBeTruthy();
    expect(ai.queryByText(/\d/)).toBeNull();
  });

  it('marks all notifications as read and refreshes the dashboard', async () => {
    let read = false;
    const fetchMock = jest.fn((url: string, init?: RequestInit) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'POST' && url.endsWith('/account/notifications/read-all')) {
        read = true;
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data: null, meta: { unread_count: 0 } }) });
      }
      if (url.endsWith('/dashboard/advocate')) {
        const data = advocateDashboard();
        if (read && data.widgets.notifications.status === 'ready') {
          data.widgets.notifications.data = {
            unread_count: 0,
            items: data.widgets.notifications.data.items.map((item) => ({ ...item, read: true })),
          };
        }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data }) });
      }
      return Promise.reject(new Error(`Unmocked request: ${method} ${url}`));
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    expect(await screen.findByText('1 unread')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Mark all as read' }));

    await waitFor(() => expect(screen.queryByText('1 unread')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/dashboard/advocate')).length).toBe(2);
  });

  it('offers a retry when the dashboard cannot load', async () => {
    let calls = 0;
    const fetchMock = jest.fn((url: string) => {
      if (url.endsWith('/dashboard/advocate')) {
        calls += 1;
        if (calls === 1) {
          return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ success: false, message: 'Server error', code: 'server_error' }) });
        }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data: advocateDashboard() }) });
      }
      return Promise.reject(new Error(`Unmocked request: ${url}`));
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    expect(await screen.findByTestId('dashboard-error')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Welcome, Asha Verma')).toBeTruthy();
  });

  it.each([
    ['one column on a portrait phone', 375, 812, 'widget-columns-single', 'widget-columns-two'],
    ['two columns on a portrait tablet', 820, 1180, 'widget-columns-two', 'widget-columns-single'],
    ['two columns on a landscape tablet', 1180, 820, 'widget-columns-two', 'widget-columns-single'],
  ])('uses %s', async (_label, width, height, shown, hidden) => {
    const layout = jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(width, height));
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    expect(screen.getByTestId(shown)).toBeTruthy();
    expect(screen.queryByTestId(hidden)).toBeNull();
    layout.mockRestore();
  });

  it('renders in Hindi', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'], { locale: 'hi' })), { initialUrl: '/advocate' });

    expect(await screen.findByText('स्वागत है, Asha Verma')).toBeTruthy();
    expect(screen.getAllByText('आगामी चरण में उपलब्ध').length).toBeGreaterThan(0);
  });
});

describe('client dashboard', () => {
  it('shows linked cases, the next hearing, status counts and the advocate', async () => {
    mockApi({ 'GET /dashboard/client': ok(clientDashboard()) });
    await renderRouter(routes(makeUser(['client'])), { initialUrl: '/client' });

    expect(await screen.findByText('Welcome, Ravi Kumar')).toBeTruthy();
    expect(within(screen.getByTestId('widget-my_cases')).getByText('Sharma v. State of UP')).toBeTruthy();
    const nextHearing = screen.getByTestId('widget-next_hearing');
    expect(within(nextHearing).getByText('Tomorrow · 10:30 am')).toBeTruthy();
    expect(within(nextHearing).getByText('District Court · Court 4')).toBeTruthy();
    expect(within(nextHearing).getByText('Purpose: Evidence')).toBeTruthy();
    expect(within(screen.getByTestId('widget-case_status')).getByLabelText('Active: 1')).toBeTruthy();
    const advocate = screen.getByTestId('widget-advocate');
    expect(within(advocate).getByText('Asha Verma')).toBeTruthy();
    expect(within(advocate).getByRole('button', { name: '+919000000001' })).toBeTruthy();
    const shared = screen.getByTestId('widget-shared_documents');
    expect(within(shared).getByText('1 document shared with you')).toBeTruthy();
    expect(within(shared).getByText('Bail order')).toBeTruthy();
  });

  it('explains how cases appear before an invitation is accepted, and keeps honest notices', async () => {
    mockApi({ 'GET /dashboard/client': ok(clientDashboard(false)) });
    await renderRouter(routes(makeUser(['client'])), { initialUrl: '/client' });

    expect(await screen.findByText('Welcome, Ravi Kumar')).toBeTruthy();
    expect(
      within(screen.getByTestId('widget-my_cases')).getByText('Your cases appear here once your advocate invites you and you accept the invitation.'),
    ).toBeTruthy();
    expect(within(screen.getByTestId('widget-next_hearing')).getByText('No upcoming hearing date.')).toBeTruthy();
    expect(within(screen.getByTestId('widget-shared_documents')).getByText('Your advocate has not shared any documents yet.')).toBeTruthy();
    for (const key of ['payments']) {
      const widget = screen.getByTestId(`widget-${key}`);
      expect(within(widget).getByText('Coming in a later phase')).toBeTruthy();
      expect(within(widget).queryByText(/\d/)).toBeNull();
    }
    expect(within(screen.getByTestId('widget-notifications')).getByText("You're all caught up")).toBeTruthy();
    expect(within(screen.getByTestId('widget-account-setup')).getByText(/1 of 2/)).toBeTruthy();
    expect(screen.queryByTestId('quick-actions')).toBeNull();
  });
});
