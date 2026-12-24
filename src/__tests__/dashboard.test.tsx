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
    'advocate/ai/_layout': SectionStack,
    'advocate/ai/index': () => <Text>ai-home-stub</Text>,
    'advocate/ai/new': () => <Text>ai-new-stub</Text>,
    'advocate/ai/[uuid]': () => <Text>ai-conversation-stub</Text>,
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
    // The practice name and the verification badge are no longer on the greeting (owner request 2026-12-22).
    expect(screen.queryByText(/Verma Chambers/)).toBeNull();
    expect(screen.queryByTestId('verification-badge')).toBeNull();
    expect(screen.queryByTestId('widget-account-setup')).toBeNull();
  });

  it('lists past hearings still without a next date, each one tap from the outcome sheet', async () => {
    const hearing = {
      uuid: 'h-9',
      case: { uuid: 'case-9', title: 'Rao v. State', case_number: null },
      hearing_date: '2026-12-05',
      hearing_time: null,
      court_name: 'High Court',
      courtroom: null,
      judge_name: null,
      purpose: null,
      status: 'scheduled',
      outcome: null,
      adjournment_reason: null,
      outcome_recorded_at: null,
      previous: null,
      next: null,
      created_at: null,
      updated_at: null,
    };
    mockApi({
      'GET /dashboard/advocate': ok(advocateDashboard()),
      'GET /hearings?scope=overdue&per_page=5': ok({ items: [hearing], pagination: { page: 1, per_page: 5, total: 1, last_page: 1 } }),
    });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });

    const card = await screen.findByTestId('pending-outcomes');
    expect(within(card).getByText('Next date pending: 1 hearing')).toBeTruthy();
    expect(within(card).getByText('Rao v. State')).toBeTruthy();
    await fireEvent.press(within(card).getByTestId('pending-add-h-9'));
    expect(await screen.findByText('What happened?')).toBeTruthy();
  });

  it('shows no pending card when every hearing has its outcome', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(advocateDashboard()),
      'GET /hearings?scope=overdue&per_page=5': ok({ items: [], pagination: { page: 1, per_page: 5, total: 0, last_page: 1 } }),
    });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    expect(await screen.findByText('Welcome, Asha Verma')).toBeTruthy();
    expect(screen.queryByTestId('pending-outcomes')).toBeNull();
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

    expect(screen.queryByTestId('widget-documents')).toBeNull();

    const hearings = screen.getByTestId('widget-hearings');
    expect(within(hearings).getByLabelText('Date passed: 1')).toBeTruthy();
    expect(within(hearings).getByText(/10:30 am · In 2 days/)).toBeTruthy();
    expect(within(hearings).getByText(/Court 4 · Arguments/)).toBeTruthy();

    // Clients, tasks, today's hearings, documents and money are not on the home screen (owner request 2026-12-16).
    for (const id of ['widget-clients', 'widget-tasks', 'widget-today_hearings', 'widget-income_summary', 'widget-expense_summary', 'widget-chambers']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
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

  it('shows honest empty states when the practice has no cases or hearings yet', async () => {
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
  });

  it('reports case modules as unavailable when the account has no practice', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(
        advocateDashboard({ practice: null }, { cases: unavailable('cases'), hearings: unavailable('hearings'), clients: unavailable('clients') }),
      ),
    });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    for (const key of ['cases', 'hearings']) {
      const widget = screen.getByTestId(`widget-${key}`);
      expect(within(widget).getByText('Coming in a later phase')).toBeTruthy();
      expect(within(widget).queryByText(/\d/)).toBeNull();
    }
  });

  it('shows the four figures and six important quick links', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    const stats = screen.getByTestId('dashboard-stats');
    for (const key of ['cases', 'hearings', 'clients', 'tasks']) expect(within(stats).getByTestId(`stat-${key}`)).toBeTruthy();
    expect(screen.getByTestId('action-ask_legal_ai')).toBeEnabled();
    expect(screen.getByTestId('action-schedule_hearing')).toBeEnabled();
    expect(screen.getByTestId('action-add_task')).toBeEnabled();
    expect(screen.getByTestId('action-upload_document')).toBeEnabled();
    // Six important links only: Edit profile is not one of them.
    expect(screen.queryByTestId('action-edit_profile')).toBeNull();
    expect(within(screen.getByTestId('quick-actions')).getAllByTestId(/^action-/)).toHaveLength(6);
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

  it('has no Legal AI card on the dashboard', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    expect(screen.queryByTestId('widget-legal_ai')).toBeNull();
  });

  it('opens a new Legal AI conversation from the quick action', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    await fireEvent.press(screen.getByTestId('action-ask_legal_ai'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/new'));
  });

  it('keeps Ask Legal AI disabled when the assistant is not available to the account', async () => {
    const data = advocateDashboard({}, { legal_ai: unavailable('legal_ai') });
    data.quick_actions = data.quick_actions.map((action) => (action.key === 'ask_legal_ai' ? { ...action, available: false, module: 'legal_ai' } : action));
    mockApi({ 'GET /dashboard/advocate': ok(data) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');

    expect(screen.getByTestId('action-ask_legal_ai')).toBeDisabled();
  });

  it('has no Notifications card on the dashboard (the bell opens them)', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(advocateDashboard()) });
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/advocate' });
    await screen.findByText('Welcome, Asha Verma');
    expect(screen.queryByTestId('widget-notifications')).toBeNull();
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
  });
});

describe('client dashboard', () => {
  it('shows linked cases, the next hearing, status counts and the advocate', async () => {
    mockApi({ 'GET /dashboard/client': ok(clientDashboard()) });
    await renderRouter(routes(makeUser(['client'])), { initialUrl: '/client' });

    expect(await screen.findByText('Welcome, Ravi Kumar')).toBeTruthy();
    expect(within(screen.getByTestId('widget-my_cases')).getByText('Sharma v. State of UP')).toBeTruthy();
    // The advocate and the next hearing are on the card at the top, not in cards of their own.
    const hero = screen.getByTestId('dashboard-hero');
    const nextHearing = within(hero).getByTestId('hero-next-hearing');
    expect(within(nextHearing).getByText('Sharma v. State of UP')).toBeTruthy();
    expect(within(nextHearing).getByText(/Tomorrow · District Court, Court 4 · Purpose: Evidence/)).toBeTruthy();
    expect(within(screen.getByTestId('widget-case_status')).getByLabelText('Active: 1')).toBeTruthy();
    const advocate = within(hero).getByTestId('hero-advocate');
    expect(within(advocate).getByText('Your advocate')).toBeTruthy();
    expect(within(advocate).getByText('Asha Verma')).toBeTruthy();
    expect(within(advocate).getByText('Verma Chambers')).toBeTruthy();
    expect(within(advocate).getByRole('button', { name: 'Call +919000000001' })).toBeTruthy();
    expect(within(advocate).getByRole('link', { name: 'Message Asha Verma' })).toBeTruthy();
    // No email on file: no email button.
    expect(within(advocate).queryByRole('button', { name: /^Email/ })).toBeNull();
    expect(screen.queryByTestId('widget-advocate')).toBeNull();
    expect(screen.queryByTestId('widget-next_hearing')).toBeNull();
    // No tip card and no tagline under the greeting.
    expect(screen.queryByTestId('coach-search')).toBeNull();
    expect(screen.queryByText(/in one place/)).toBeNull();
    const shared = screen.getByTestId('widget-shared_documents');
    // Named like "My cases"; no count line above the list.
    expect(within(shared).getByText('My documents')).toBeTruthy();
    expect(within(shared).queryByText(/shared with you/)).toBeNull();
    expect(within(shared).getByText('Bail order')).toBeTruthy();
  });

  it('explains how cases appear before an invitation is accepted, and keeps honest notices', async () => {
    mockApi({ 'GET /dashboard/client': ok(clientDashboard(false)) });
    await renderRouter(routes(makeUser(['client'])), { initialUrl: '/client' });

    expect(await screen.findByText('Welcome, Ravi Kumar')).toBeTruthy();
    expect(
      within(screen.getByTestId('widget-my_cases')).getByText('Your cases appear here once your advocate invites you and you accept the invitation.'),
    ).toBeTruthy();
    // No case yet: no hearing on the top card, and empty status and document cards are left out.
    expect(screen.queryByTestId('hero-next-hearing')).toBeNull();
    expect(screen.queryByTestId('widget-next_hearing')).toBeNull();
    expect(screen.queryByTestId('widget-case_status')).toBeNull();
    expect(screen.queryByTestId('widget-shared_documents')).toBeNull();
    expect(screen.queryByTestId('widget-account-setup')).toBeNull();
    expect(screen.queryByTestId('quick-actions')).toBeNull();
  });
});
