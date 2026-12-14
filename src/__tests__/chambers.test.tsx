import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import CaseDetail from '@/app/advocate/cases/[uuid]/index';
import CasesLayout from '@/app/advocate/cases/_layout';
import CasesIndex from '@/app/advocate/cases/index';
import ClientDetail from '@/app/advocate/clients/[uuid]/index';
import ClientsLayout from '@/app/advocate/clients/_layout';
import HearingDetail from '@/app/advocate/hearings/[uuid]/index';
import HearingsLayout from '@/app/advocate/hearings/_layout';
import NewHearing from '@/app/advocate/hearings/new';
import AdvocateHome from '@/app/advocate/index';
import ChamberDetail from '@/app/advocate/settings/chambers/[uuid]/index';
import EditChamber from '@/app/advocate/settings/chambers/[uuid]/edit';
import MemberDetail from '@/app/advocate/settings/chambers/[uuid]/members/[user]';
import ChambersHome from '@/app/advocate/settings/chambers/index';
import NewChamber from '@/app/advocate/settings/chambers/new';
import SettingsLayout from '@/app/advocate/settings/_layout';
import SettingsIndex from '@/app/advocate/settings/index';
import type { AuthUser } from '@/features/auth/types';
import { describeChamberActivity } from '@/features/chambers/format';
import type { AuditEntry, Chamber, ChamberInvitation, Member, MemberActivity, Practice, RolesData } from '@/features/chambers/types';
import type { AdvocateDashboardData, ChambersWidgetData, Widget } from '@/features/dashboard/types';
import type { Hearing } from '@/features/hearings/types';
import type { Client, LegalCase } from '@/features/practice/types';
import { PRACTICE_STORAGE_KEY, clearSelectedPractice, getSelectedPractice, setSelectedPractice } from '@/lib/api/practiceSelection';
import i18n from '@/lib/i18n';
import { makeUser, pickValue, rootLayoutFor } from '@/test/utils';

// ── API stub ─────────────────────────────────────────────────────────────

interface ApiRequest {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
  practice: string | null;
}
type Result = { status?: number; body: unknown } | undefined;
type Handler = (request: ApiRequest) => Result;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const fail = (status: number, code: string, message = 'Refused', meta?: Record<string, unknown>) => ({ status, body: { success: false, code, message, ...(meta ? { meta } : {}) } });

/** Stubs fetch: the test's handler first, then the shared chamber world. Unmatched requests reject. */
function mockApi(handler: Handler = () => undefined): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const practice = new Headers(init?.headers).get('X-Practice');
    const request = { method, path, search: url.searchParams, body, practice };
    const result = handler(request) ?? world(request);
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const lastBody = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(calls(mock, method, path).at(-1)!.init?.body));
const headerOf = (call: { init?: RequestInit }, name: string) => new Headers(call.init?.headers).get(name);

// ── Fixtures ─────────────────────────────────────────────────────────────

const ALL = [
  'practice.view_all',
  'cases.manage',
  'work.assign',
  'hearings.manage',
  'documents.upload',
  'documents.share',
  'documents.restricted',
  'members.invite',
  'members.manage',
  'chamber.statistics',
  'audit.view',
  'reminders.settings',
];
const JUNIOR = ['hearings.manage', 'documents.upload'];
const ME = '00000000-0000-4000-8000-000000000001';

const independent: Practice = { uuid: 'p-own', name: 'Asha Verma', type: 'individual_practice', role: 'owner', permissions: ALL, is_default: true, members: 1 };
const chamberPractice = (overrides: Partial<Practice> = {}): Practice => ({
  uuid: 'ch-1',
  name: 'Verma Chambers',
  type: 'chamber',
  role: 'owner',
  permissions: ALL,
  is_default: false,
  members: 3,
  ...overrides,
});

function makeChamber(overrides: Partial<Chamber> = {}): Chamber {
  return {
    uuid: 'ch-1',
    name: 'Verma Chambers',
    description: 'Criminal and civil practice',
    city: 'Lucknow',
    court: 'Allahabad High Court, Lucknow Bench',
    email: null,
    phone: null,
    owner: { uuid: ME, name: 'Asha Verma' },
    role: 'owner',
    permissions: ALL,
    counts: { members: 3, pending_invitations: 1 },
    created_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

function makeMember(overrides: Partial<Member>): Member {
  return {
    uuid: 'u-x',
    name: 'Member',
    role: 'advocate',
    permissions: [],
    custom_permissions: false,
    is_owner: false,
    me: false,
    joined_at: '2026-12-02T10:00:00+00:00',
    email: null,
    phone: null,
    ...overrides,
  };
}

const members = (): Member[] => [
  makeMember({ uuid: ME, name: 'Asha Verma', role: 'owner', permissions: ALL, is_owner: true, me: true }),
  makeMember({ uuid: 'u-2', name: 'Rohan Mehta', role: 'junior_advocate', permissions: JUNIOR, phone: '+919000000010' }),
  makeMember({ uuid: 'u-3', name: 'Priya Singh', role: 'advocate', permissions: ['cases.manage', 'hearings.manage', 'documents.upload', 'documents.share'] }),
];

const roles = (customized = false): RolesData => ({
  roles: [
    { role: 'owner', permissions: ALL, customized: false },
    { role: 'senior_advocate', permissions: ALL.filter((p) => !['members.manage', 'reminders.settings'].includes(p)), customized: false },
    { role: 'advocate', permissions: ['cases.manage', 'hearings.manage', 'documents.upload', 'documents.share'], customized: false },
    { role: 'junior_advocate', permissions: JUNIOR, customized },
    { role: 'staff', permissions: ['documents.upload'], customized: false },
  ],
  permissions: ALL,
  assignable_roles: ['senior_advocate', 'advocate', 'junior_advocate', 'staff'],
});

const invitation = (overrides: Partial<ChamberInvitation> = {}): ChamberInvitation => ({
  uuid: 'inv-1',
  chamber: { uuid: 'ch-9', name: 'Mishra Chambers' },
  contact: '+91******3210',
  role: 'junior_advocate',
  status: 'pending',
  message: 'Join us for the criminal matters.',
  invited_by: { uuid: 'u-9', name: 'K. Mishra' },
  expires_at: '2026-12-15T10:00:00+00:00',
  responded_at: null,
  created_at: '2026-12-08T10:00:00+00:00',
  ...overrides,
});

const workload = [
  {
    user: { uuid: 'u-2', name: 'Rohan Mehta' },
    role: 'junior_advocate' as const,
    active_cases: 4,
    hearings_next_7_days: 2,
    overdue_hearings: 1,
    open_tasks: 3,
    overdue_tasks: 0,
    documents_30_days: 6,
    last_activity_at: '2026-12-07T10:00:00+00:00',
  },
];

function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: null,
    filing_year: 2026,
    category: 'criminal',
    case_type: null,
    court_name: 'District Court',
    court_location: 'Lucknow',
    judge_name: null,
    petitioner: null,
    respondent: null,
    opposing_advocate: null,
    client_side: null,
    status: 'active',
    priority: 'high',
    filed_on: null,
    next_hearing_date: null,
    description: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: ME, name: 'Asha Verma' },
    team: [{ uuid: 'u-2', name: 'Rohan Mehta', role: 'junior_advocate' }],
    clients: [],
    acts: [],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    uuid: 'client-1',
    type: 'individual',
    name: 'Ravi Kumar',
    phone: '+919000000002',
    alternate_phone: null,
    email: null,
    address: null,
    city: null,
    state: null,
    pincode: null,
    preferred_locale: 'en',
    internal_notes: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: ME, name: 'Asha Verma' },
    portal: { status: 'none', invitation: null },
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

function makeHearing(overrides: Partial<Hearing> = {}): Hearing {
  return {
    uuid: 'hearing-1',
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
    hearing_date: '2026-12-20',
    hearing_time: null,
    court_name: 'District Court',
    courtroom: null,
    judge_name: null,
    purpose: null,
    notes: null,
    status: 'scheduled',
    outcome: null,
    adjournment_reason: null,
    outcome_recorded_at: null,
    assignee: { uuid: 'u-2', name: 'Rohan Mehta' },
    previous: null,
    next: null,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data });

function dashboard(practiceName: string, chambers: ChambersWidgetData = { invitations: [], memberships: [], current: null }): AdvocateDashboardData {
  const empty = { status: 'unavailable', module: 'billing', data: null } as const;
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: 'x', name: practiceName, type: 'chamber', role: 'owner' },
    verification_status: 'verified',
    widgets: {
      cases: ready({ total: 0, active: 0, pending: 0, closed: 0, recent: [] }),
      hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
      tasks: ready({ open: 0, due_today: 0, overdue: 0, urgent: 0, items: [] }),
      clients: ready({ total: 0, with_portal: 0, recent: [] }),
      documents: ready({ total: 0, this_week: 0, shared: 0, recent: [] }),
      chambers: ready(chambers),
      fees: empty,
      court_tracker: { ...empty, module: 'court_tracker' },
      legal_ai: { ...empty, module: 'legal_ai' },
      notifications: ready({ unread_count: 0, items: [] }),
      account_setup: ready({ completed: 4, total: 4, items: [] }),
    },
    quick_actions: [
      { key: 'new_case', available: true, module: null },
      { key: 'schedule_hearing', available: true, module: null },
      { key: 'upload_document', available: true, module: null },
    ],
    generated_at: '2026-12-08T09:30:00+00:00',
  };
}

/** Default answers shared by every test (a chamber the user owns, three members). */
function world({ method, path, search }: ApiRequest): Result {
  if (method === 'GET' && path === '/practices') return ok({ items: [independent, chamberPractice()], default: 'p-own' });
  if (method === 'GET' && path === '/chamber-invitations') return ok({ items: [] });
  if (method === 'GET' && path === '/chambers/ch-1') return ok({ chamber: makeChamber() });
  if (method === 'GET' && path === '/chambers/ch-1/members') return ok({ items: members() });
  if (method === 'GET' && path === '/chambers/ch-1/roles') return ok(roles());
  if (method === 'GET' && path === '/chambers/ch-1/invitations') return ok({ items: [] });
  if (method === 'GET' && path === '/chambers/ch-1/dashboard') {
    return ok({
      totals: {
        members: 3,
        senior_advocates: 0,
        advocates: 1,
        junior_advocates: 1,
        staff: 0,
        pending_invitations: 1,
        clients: 12,
        cases: 20,
        active_cases: 15,
        hearings_this_week: 5,
        overdue_hearings: 1,
        open_tasks: 7,
        overdue_tasks: 2,
        documents: 40,
      },
      members: workload,
      generated_at: '2026-12-08T09:00:00+00:00',
    });
  }
  if (method === 'GET' && path === '/chambers/ch-1/audit') return ok({ items: [], pagination: { page: Number(search.get('page') ?? 1), per_page: 25, total: 0, last_page: 1 } });
  if (method === 'GET' && path === '/practice/members') {
    return ok({
      items: [
        { uuid: ME, name: 'Asha Verma', role: 'owner', me: true },
        { uuid: 'u-2', name: 'Rohan Mehta', role: 'junior_advocate', me: false },
        { uuid: 'u-3', name: 'Priya Singh', role: 'advocate', me: false },
      ],
    });
  }
  return undefined;
}

// ── Routes ───────────────────────────────────────────────────────────────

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
    'advocate/index': AdvocateHome,
    'advocate/cases/_layout': CasesLayout,
    'advocate/cases/index': CasesIndex,
    'advocate/cases/[uuid]/index': CaseDetail,
    'advocate/clients/_layout': ClientsLayout,
    'advocate/clients/index': stub('clients'),
    'advocate/clients/[uuid]/index': ClientDetail,
    'advocate/hearings/_layout': HearingsLayout,
    'advocate/hearings/index': stub('hearings'),
    'advocate/hearings/new': NewHearing,
    'advocate/hearings/[uuid]/index': HearingDetail,
    'advocate/documents': stub('documents'),
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': SettingsIndex,
    'advocate/settings/chambers/index': ChambersHome,
    'advocate/settings/chambers/new': NewChamber,
    'advocate/settings/chambers/[uuid]/index': ChamberDetail,
    'advocate/settings/chambers/[uuid]/edit': EditChamber,
    'advocate/settings/chambers/[uuid]/members/[user]': MemberDetail,
  };
}

const advocate = () => makeUser(['advocate'], { name: 'Asha Verma' });
const open = (url: string, user: AuthUser = advocate()) => renderRouter(routes(user), { initialUrl: url });

afterEach(async () => {
  clearSelectedPractice();
  await AsyncStorage.clear();
  await act(() => i18n.changeLanguage('en'));
});

// ── Practice selection ───────────────────────────────────────────────────

describe('practice selection', () => {
  it('switches practice from Settings: remembers it, sends X-Practice and reloads the dashboard', async () => {
    const mock = mockApi(({ method, path, practice }) => {
      if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard(practice === 'ch-1' ? 'Chamber dashboard' : 'Own dashboard'));
      return undefined;
    });
    await open('/advocate/settings');

    // Settings: the switcher (two practices) and the way to Chambers.
    const switcher = await screen.findByTestId('practice-switcher');
    expect(screen.getByTestId('open-chambers')).toBeTruthy();
    expect(within(switcher).getByRole('radio', { name: 'Asha Verma (independent)' }).props.accessibilityState.checked).toBe(true);
    // Requests before the switch name no practice (the API uses the default one).
    expect(calls(mock, 'GET', '/practices').every((call) => headerOf(call, 'X-Practice') === null)).toBe(true);

    await fireEvent.press(within(switcher).getByRole('radio', { name: 'Verma Chambers' }));

    expect(screen).toHavePathname('/advocate');
    expect(await screen.findByText(/Chamber dashboard/)).toBeTruthy();
    await waitFor(() => expect(calls(mock, 'GET', '/dashboard/advocate').length).toBeGreaterThan(0));
    expect(calls(mock, 'GET', '/dashboard/advocate').every((call) => headerOf(call, 'X-Practice') === 'ch-1')).toBe(true);
    expect(getSelectedPractice()).toBe('ch-1');
    await waitFor(async () => expect(await AsyncStorage.getItem(PRACTICE_STORAGE_KEY)).toBe('ch-1'));
  });

  it('drops the previous practice data when switching on the dashboard', async () => {
    const mock = mockApi(({ method, path, practice }) => {
      if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard(practice === 'ch-1' ? 'Chamber dashboard' : 'Own dashboard'));
      return undefined;
    });
    await open('/advocate');

    expect(await screen.findByText(/Own dashboard/)).toBeTruthy();
    const switcher = await screen.findByTestId('practice-switcher');
    await fireEvent.press(within(switcher).getByRole('radio', { name: 'Verma Chambers' }));

    expect(await screen.findByText(/Chamber dashboard/)).toBeTruthy();
    expect(screen.queryByText(/Own dashboard/)).toBeNull();
    expect(headerOf(calls(mock, 'GET', '/dashboard/advocate').at(-1)!, 'X-Practice')).toBe('ch-1');
  });

  it('hides the switcher with a single practice', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practices') return ok({ items: [independent], default: 'p-own' });
      if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard('Asha Verma'));
      return undefined;
    });
    await open('/advocate');
    expect(await screen.findByTestId('widget-chambers')).toBeTruthy();
    expect(screen.queryByTestId('practice-switcher')).toBeNull();
  });

  it('recovers from practice_unavailable: clears the practice and reloads in the default one', async () => {
    setSelectedPractice('ch-gone');
    const mock = mockApi(({ method, path, practice }) => {
      if (practice === 'ch-gone') return fail(403, 'practice_unavailable');
      if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard('Own dashboard'));
      return undefined;
    });
    await open('/advocate');

    expect(await screen.findByText(/Own dashboard/)).toBeTruthy();
    expect(screen.getByTestId('practice-unavailable-notice')).toHaveTextContent(/no longer have access/);
    expect(getSelectedPractice()).toBeNull();
    expect(headerOf(calls(mock, 'GET', '/dashboard/advocate').at(-1)!, 'X-Practice')).toBeNull();
    expect(await AsyncStorage.getItem(PRACTICE_STORAGE_KEY)).toBeNull();
  });

  it('forgets the selected practice on sign-out', async () => {
    setSelectedPractice('ch-1');
    mockApi();
    await open('/advocate/settings');
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(getSelectedPractice()).toBeNull());
  });
});

// ── Permission-aware UI ──────────────────────────────────────────────────

describe('permissions in the selected practice', () => {
  const junior = () =>
    mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/practices') {
        return ok({ items: [independent, chamberPractice({ role: 'junior_advocate', permissions: JUNIOR })], default: 'p-own' });
      }
      if (method === 'GET' && path === '/cases') return ok({ items: [makeCase()], pagination: { page: Number(search.get('page') ?? 1), per_page: 15, total: 1, last_page: 1 } });
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0, hearings: 0, tasks: 0 } });
      if (method === 'GET' && path === '/practice/members') return ok({ items: [{ uuid: 'u-2', name: 'Rohan Mehta', me: true }] });
      if (method === 'GET' && path === '/cases/case-1/hearings') return ok({ next: null, items: [] });
      return undefined;
    });

  it('hides "New case" from a junior advocate', async () => {
    setSelectedPractice('ch-1');
    const mock = junior();
    await open('/advocate/cases');
    expect(await screen.findByText('Sharma v. State of UP')).toBeTruthy();
    await waitFor(() => expect(calls(mock, 'GET', '/practices').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByTestId('new-case')).toBeNull());
  });

  it('hides case editing from a junior advocate but keeps hearings', async () => {
    setSelectedPractice('ch-1');
    junior();
    await open('/advocate/cases/case-1');
    expect(await screen.findByTestId('case-detail')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('edit-case')).toBeNull());
    // Team section is read-only without work.assign.
    expect(await screen.findByTestId('case-team')).toBeTruthy();
    expect(screen.queryByTestId('change-team')).toBeNull();

    await fireEvent.press(screen.getByRole('radio', { name: /^Hearings/ }));
    expect(await screen.findByTestId('case-schedule-hearing')).toBeTruthy();
  });

  it('shows everything to the owner of the practice', async () => {
    setSelectedPractice('ch-1');
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases') return ok({ items: [], pagination: { page: 1, per_page: 15, total: 0, last_page: 1 } });
      return undefined;
    });
    await open('/advocate/cases');
    await screen.findByTestId('cases-screen');
    await waitFor(() => expect(calls(global.fetch as jest.Mock, 'GET', '/practices').length).toBeGreaterThan(0));
    expect(screen.getByTestId('new-case')).toBeTruthy();
  });

  it('translates 403 permission_denied with the missing permission', async () => {
    mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/chambers/ch-1/invitations') return fail(403, 'permission_denied', 'Forbidden', { permission: 'members.invite' });
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=members');
    await fireEvent.changeText(await screen.findByTestId('invite-contact'), '+919876543210');
    await fireEvent.press(screen.getByTestId('send-invitation'));
    expect(await screen.findByText('You don’t have the “Invite advocates” permission in this practice. Ask the chamber owner.'.replace('’', "'"))).toBeTruthy();
  });
});

// ── Chambers screens ─────────────────────────────────────────────────────

describe('chambers home', () => {
  it('lists invitations to accept or decline and my chambers', async () => {
    let pending = [invitation(), invitation({ uuid: 'inv-2', chamber: { uuid: 'ch-8', name: 'Rao Chambers' }, role: 'advocate', message: null })];
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chamber-invitations') return ok({ items: pending });
      if (method === 'POST' && path === '/chamber-invitations/inv-1/accept') {
        pending = pending.filter((i) => i.uuid !== 'inv-1');
        return ok({ practice: chamberPractice({ uuid: 'ch-9', name: 'Mishra Chambers', role: 'junior_advocate', permissions: JUNIOR }) });
      }
      if (method === 'POST' && path === '/chamber-invitations/inv-2/reject') {
        pending = pending.filter((i) => i.uuid !== 'inv-2');
        return ok({ invitation: invitation({ uuid: 'inv-2', status: 'rejected' }) });
      }
      return undefined;
    });
    await open('/advocate/settings/chambers');

    expect(await screen.findByTestId('chambers-screen')).toBeTruthy();
    const offer = within(await screen.findByTestId('chamber-invitation-inv-1'));
    expect(offer.getByText('Mishra Chambers')).toBeTruthy();
    expect(offer.getByText(/As Junior advocate · Invited by K. Mishra · Expires/)).toBeTruthy();
    expect(within(screen.getByTestId('my-chambers')).getByText('Verma Chambers')).toBeTruthy();
    expect(within(screen.getByTestId('my-chambers')).queryByText('Asha Verma')).toBeNull();

    const practicesBefore = calls(mock, 'GET', '/practices').length;
    await fireEvent.press(screen.getByTestId('accept-inv-1'));
    await waitFor(() => expect(calls(mock, 'POST', '/chamber-invitations/inv-1/accept')).toHaveLength(1));
    await waitFor(() => expect(calls(mock, 'GET', '/practices').length).toBeGreaterThan(practicesBefore));
    await waitFor(() => expect(screen.queryByTestId('chamber-invitation-inv-1')).toBeNull());

    await fireEvent.press(screen.getByTestId('reject-inv-2'));
    await waitFor(() => expect(calls(mock, 'POST', '/chamber-invitations/inv-2/reject')).toHaveLength(1));
    expect(await screen.findByText('No invitations waiting.')).toBeTruthy();
  });

  it('opens Chambers from Settings', async () => {
    mockApi();
    await open('/advocate/settings');
    await fireEvent.press(await screen.findByTestId('open-chambers'));
    expect(await screen.findByTestId('chambers-screen')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/settings/chambers');
  });

  it('creates a chamber and opens it', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/chambers') return ok({ chamber: makeChamber({ uuid: 'ch-new', name: 'Gupta Chambers' }) }, 201);
      if (method === 'GET' && path === '/chambers/ch-new') return ok({ chamber: makeChamber({ uuid: 'ch-new', name: 'Gupta Chambers' }) });
      if (method === 'GET' && path === '/chambers/ch-new/dashboard') return world({ method, path: '/chambers/ch-1/dashboard', search: new URLSearchParams(), body: undefined, practice: null });
      return undefined;
    });
    await open('/advocate/settings/chambers/new');

    expect(await screen.findByTestId('chamber-form')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('submit-chamber'));
    expect(screen.getByText('Enter a name of at least 3 characters.')).toBeTruthy();
    expect(calls(mock, 'POST', '/chambers')).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('chamber-name'), '  Gupta Chambers ');
    await fireEvent.changeText(screen.getByLabelText('City'), 'Kanpur');
    await fireEvent.press(screen.getByTestId('submit-chamber'));

    await waitFor(() =>
      expect(lastBody(mock, 'POST', '/chambers')).toEqual({ name: 'Gupta Chambers', description: null, city: 'Kanpur', court: null, email: null, phone: null }),
    );
    expect(await screen.findByTestId('chamber-detail')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/settings/chambers/ch-new');
  });
});

describe('chamber detail', () => {
  it('shows the overview with totals and member workload, and opens a section from ?tab=', async () => {
    mockApi();
    await open('/advocate/settings/chambers/ch-1');
    expect(await screen.findByTestId('chamber-detail')).toBeTruthy();
    expect(screen.getByTestId('my-chamber-role')).toHaveTextContent('Owner');
    expect(await screen.findByTestId('chamber-workload')).toBeTruthy();
    expect(within(screen.getByTestId('chamber-workload')).getByText('4 active cases · 2 hearings in 7 days · 3 open tasks · 6 documents in 30 days')).toBeTruthy();
    expect(screen.getByTestId('stat-clients')).toHaveTextContent(/12/);
    // Every section is offered to the owner.
    for (const name of ['Overview', 'Members (3)', 'Invitations', 'Roles', 'Audit log']) expect(screen.getByRole('radio', { name })).toBeTruthy();
  });

  it('offers only permitted sections and no statistics to a junior advocate', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1') return ok({ chamber: makeChamber({ role: 'junior_advocate', permissions: JUNIOR }) });
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=audit');
    expect(await screen.findByTestId('chamber-detail')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Audit log' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Invitations' })).toBeNull();
    expect(screen.getByTestId('no-statistics')).toBeTruthy();
    expect(screen.queryByTestId('edit-chamber')).toBeNull();
    expect(calls(global.fetch as jest.Mock, 'GET', '/chambers/ch-1/dashboard')).toHaveLength(0);
  });

  it('invites an advocate with a role and message', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/chambers/ch-1/invitations') return ok({ invitation: invitation({ chamber: { uuid: 'ch-1', name: 'Verma Chambers' } }) }, 201);
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=members');

    const form = within(await screen.findByTestId('chamber-invite-form'));
    await fireEvent.changeText(screen.getByTestId('invite-contact'), '98765');
    await fireEvent.press(screen.getByTestId('send-invitation'));
    expect(form.getByText('Enter a mobile number with country code (e.g. +919876543210) or an email address.')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('invite-contact'), '+919876543210');
    await fireEvent.press(within(screen.getByTestId('invite-role')).getByRole('radio', { name: 'Senior advocate' }));
    await fireEvent.changeText(form.getByLabelText('Message (optional)'), 'Welcome aboard');
    await fireEvent.press(screen.getByTestId('send-invitation'));

    await waitFor(() =>
      expect(lastBody(mock, 'POST', '/chambers/ch-1/invitations')).toEqual({ contact: '+919876543210', role: 'senior_advocate', message: 'Welcome aboard' }),
    );
    // The real expiry date from the API (the period is configurable), not a fixed number of days.
    expect(await screen.findByText(/^Invitation sent\. It expires on .+ unless accepted\.$/)).toBeTruthy();
    expect(screen.queryByText(/7 days/)).toBeNull();
  });

  it('changes a member’s role and custom permissions', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'PATCH' && path === '/chambers/ch-1/members/u-2') return ok({ member: members()[1] });
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=members');

    expect(await screen.findByTestId('member-u-2')).toBeTruthy();
    // The owner and yourself cannot be managed.
    expect(screen.queryByTestId(`manage-${ME}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('manage-u-2'));

    await fireEvent.press(within(screen.getByTestId('member-role')).getByRole('radio', { name: 'Advocate' }));
    await fireEvent.press(screen.getByTestId('save-member-role'));
    await waitFor(() => expect(lastBody(mock, 'PATCH', '/chambers/ch-1/members/u-2')).toEqual({ role: 'advocate' }));

    await fireEvent(screen.getByTestId('member-perm-work.assign'), 'valueChange', true);
    await fireEvent(screen.getByTestId('member-perm-documents.upload'), 'valueChange', false);
    await fireEvent.press(screen.getByTestId('save-member-permissions'));
    await waitFor(() => expect(lastBody(mock, 'PATCH', '/chambers/ch-1/members/u-2')).toEqual({ permissions: ['hearings.manage', 'work.assign'] }));
  });

  it('puts a member back on the role permissions', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1/members') {
        return ok({ items: members().map((m) => (m.uuid === 'u-2' ? { ...m, custom_permissions: true, permissions: ['hearings.manage'] } : m)) });
      }
      if (method === 'PATCH' && path === '/chambers/ch-1/members/u-2') return ok({ member: members()[1] });
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=members');
    expect(within(await screen.findByTestId('member-u-2')).getByText('Custom permissions')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('manage-u-2'));
    await fireEvent.press(screen.getByTestId('reset-member-permissions'));
    await waitFor(() => expect(lastBody(mock, 'PATCH', '/chambers/ch-1/members/u-2')).toEqual({ permissions: null }));
  });

  it('removes a member after confirming and moves their work to the chosen member', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'DELETE' && path === '/chambers/ch-1/members/u-2') return ok({ reassigned: { cases: 4, clients: 2, hearings: 3, tasks: 1 } });
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=members');
    await fireEvent.press(await screen.findByTestId('manage-u-2'));

    const reassign = within(screen.getByTestId('reassign-to'));
    expect(reassign.getByRole('radio', { name: 'Asha Verma (owner)' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(reassign.getByRole('radio', { name: 'Priya Singh' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove member' }));
    expect(screen.getByText('Remove Rohan Mehta from the chamber? Their access ends at once and their work moves to Priya Singh.')).toBeTruthy();
    expect(calls(mock, 'DELETE', '/chambers/ch-1/members/u-2')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('confirm-action'));

    await waitFor(() => expect(lastBody(mock, 'DELETE', '/chambers/ch-1/members/u-2')).toEqual({ reassign_to: 'u-3' }));
    expect(await screen.findByTestId('member-removed')).toHaveTextContent('Rohan Mehta was removed. Moved: 4 cases, 2 clients, 3 hearings, 1 tasks.');
  });

  it('lets a member leave (not the owner)', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1') return ok({ chamber: makeChamber({ role: 'advocate', permissions: JUNIOR }) });
      if (method === 'POST' && path === '/chambers/ch-1/leave') return ok(null);
      return undefined;
    });
    setSelectedPractice('ch-1');
    await open('/advocate/settings/chambers/ch-1?tab=members');
    expect(await screen.findByTestId('leave-chamber')).toBeTruthy();
    expect(screen.queryByTestId('chamber-invite-form')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave chamber' }));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(calls(mock, 'POST', '/chambers/ch-1/leave')).toHaveLength(1));
    expect(await screen.findByTestId('chambers-screen')).toBeTruthy();
    expect(getSelectedPractice()).toBeNull();
  });

  it('lists and cancels chamber invitations', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/chambers/ch-1/invitations') {
        const sent = invitation({ uuid: 'inv-5', chamber: { uuid: 'ch-1', name: 'Verma Chambers' }, contact: '+919876543210' });
        return ok({ items: search.get('status') === 'all' ? [sent, invitation({ uuid: 'inv-6', contact: 'old@example.com', status: 'expired' })] : [sent] });
      }
      if (method === 'DELETE' && path === '/chambers/ch-1/invitations/inv-5') return ok(null);
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=invitations');

    const row = within(await screen.findByTestId('invitation-inv-5'));
    expect(row.getByText('+919876543210')).toBeTruthy();
    expect(row.getByText('Pending')).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId('invitation-status-filter')).getByRole('radio', { name: 'All' }));
    expect(within(await screen.findByTestId('invitation-inv-6')).getByText('Expired')).toBeTruthy();
    expect(calls(mock, 'GET', '/chambers/ch-1/invitations').at(-1)!.url.searchParams.get('status')).toBe('all');

    await fireEvent.press(within(screen.getByTestId('invitation-inv-5')).getByRole('button', { name: 'Cancel invitation' }));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(calls(mock, 'DELETE', '/chambers/ch-1/invitations/inv-5')).toHaveLength(1));
  });

  it('edits the permission matrix of a role and resets a customized one', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chambers/ch-1/roles') return ok(roles(true));
      if (method === 'PUT' && path === '/chambers/ch-1/roles/junior_advocate') return ok(null);
      if (method === 'DELETE' && path === '/chambers/ch-1/roles/junior_advocate') return ok(null);
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=roles');

    // The owner role is shown but locked.
    await fireEvent.press(within(await screen.findByTestId('role-picker')).getByRole('radio', { name: 'Owner' }));
    expect(screen.getByTestId('role-owner-audit.view').props.disabled).toBe(true);
    expect(screen.queryByTestId('save-role-owner')).toBeNull();

    await fireEvent.press(within(screen.getByTestId('role-picker')).getByRole('radio', { name: 'Junior advocate' }));
    const section = within(screen.getByTestId('role-junior_advocate'));
    expect(section.getByText('Customized')).toBeTruthy();
    expect(section.getByText('Share documents')).toBeTruthy();
    expect(section.getByText("Share documents with the case's clients.")).toBeTruthy();
    expect(screen.getByTestId('role-junior_advocate-documents.share').props.value).toBe(false);

    await fireEvent(screen.getByTestId('role-junior_advocate-documents.share'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('save-role-junior_advocate'));
    await waitFor(() =>
      expect(lastBody(mock, 'PUT', '/chambers/ch-1/roles/junior_advocate')).toEqual({ permissions: ['hearings.manage', 'documents.upload', 'documents.share'] }),
    );

    await fireEvent.press(section.getByRole('button', { name: 'Reset to defaults' }));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(calls(mock, 'DELETE', '/chambers/ch-1/roles/junior_advocate')).toHaveLength(1));
  });

  it('shows the audit log with filters and pages', async () => {
    const entry = (overrides: Partial<AuditEntry>): AuditEntry => ({
      uuid: 'a-1',
      type: 'member_role_changed',
      actor: { uuid: ME, name: 'Asha Verma' },
      subject_user: { uuid: 'u-2', name: 'Rohan Mehta' },
      subject: null,
      properties: { from: 'advocate', to: 'junior_advocate' },
      created_at: '2026-12-08T10:00:00+00:00',
      ...overrides,
    });
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/chambers/ch-1/audit') {
        const pageNo = Number(search.get('page') ?? 1);
        const items =
          search.get('type') === 'case_assigned'
            ? [entry({ uuid: 'a-3', type: 'case_assigned', subject: { type: 'case', uuid: 'case-1', label: 'Sharma v. State of UP' }, properties: {} })]
            : [entry({}), entry({ uuid: 'a-2', type: 'member_invited', subject_user: null, actor: null, properties: { contact: '+91******3210', role: 'staff' } })];
        return ok({ items, pagination: { page: pageNo, per_page: 25, total: 30, last_page: 2 } });
      }
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1?tab=audit');

    const log = within(await screen.findByTestId('chamber-audit'));
    expect(await log.findByText('Rohan Mehta: role changed from Advocate to Junior advocate')).toBeTruthy();
    expect(log.getByText('+91******3210 invited as Staff')).toBeTruthy();
    expect(log.getByText(/^Automatic · /)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls(mock, 'GET', '/chambers/ch-1/audit').at(-1)!.url.searchParams.get('page')).toBe('2'));

    await fireEvent.press(within(screen.getByTestId('audit-type-filter')).getByRole('radio', { name: 'Case assigned' }));
    expect(await log.findByText('Case Sharma v. State of UP assigned to Rohan Mehta')).toBeTruthy();
    const last = calls(mock, 'GET', '/chambers/ch-1/audit').at(-1)!.url.searchParams;
    expect([last.get('type'), last.get('page')]).toEqual(['case_assigned', '1']);

    await fireEvent.press(within(screen.getByTestId('audit-member-filter')).getByRole('radio', { name: 'Rohan Mehta' }));
    await waitFor(() => expect(calls(mock, 'GET', '/chambers/ch-1/audit').at(-1)!.url.searchParams.get('member')).toBe('u-2'));
  });

  it('describes removals with the moved work', () => {
    const t = i18n.getFixedT('en');
    expect(
      describeChamberActivity(
        { type: 'member_removed', subject_user: { uuid: 'u-2', name: 'Rohan Mehta' }, properties: { reassigned_to: ME, counts: { cases: 2, clients: 1, hearings: 0, tasks: 3 } } },
        t,
      ),
    ).toBe('Rohan Mehta removed from the chamber · work moved: 2 cases, 1 clients, 0 hearings, 3 tasks');
  });
});

describe('member detail', () => {
  it('shows role, permissions, workload and activity with "load more"', async () => {
    const first: MemberActivity[] = [
      { source: 'chamber', type: 'member_role_changed', case: null, document: null, subject_user: { uuid: 'u-2', name: 'Rohan Mehta' }, properties: { from: 'advocate', to: 'junior_advocate' }, created_at: '2026-12-08T10:00:00+00:00' },
      { source: 'case', type: 'status_changed', case: { uuid: 'case-1', title: 'Sharma v. State of UP' }, document: null, subject_user: null, properties: { from: 'pending', to: 'active' }, created_at: '2026-12-07T10:00:00+00:00' },
    ];
    const older: MemberActivity[] = [
      { source: 'document', type: 'uploaded', case: { uuid: 'case-1', title: 'Sharma v. State of UP' }, document: { uuid: 'doc-1', title: 'Bail application' }, subject_user: null, properties: { file: 'bail.pdf' }, created_at: '2026-12-01T10:00:00+00:00' },
    ];
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/chambers/ch-1/members/u-2/activity') {
        return search.get('before') === 'cursor-1' ? ok({ items: older, next_before: null }) : ok({ items: first, next_before: 'cursor-1' });
      }
      return undefined;
    });
    await open('/advocate/settings/chambers/ch-1/members/u-2');

    expect(await screen.findByTestId('member-detail')).toBeTruthy();
    expect(screen.getByTestId('member-role-badge')).toHaveTextContent('Junior advocate');
    const permissions = within(screen.getByTestId('member-permissions'));
    expect(permissions.getByText('Manage hearings')).toBeTruthy();
    expect(permissions.getByText('Upload documents')).toBeTruthy();
    expect(within(await screen.findByTestId('member-workload')).getByTestId('stat-active_cases')).toHaveTextContent(/4/);

    const activity = within(await screen.findByTestId('member-activity'));
    expect(await activity.findByText('Rohan Mehta: role changed from Advocate to Junior advocate')).toBeTruthy();
    expect(activity.getByText('Status changed from Pending to Active')).toBeTruthy();
    expect(activity.queryByText('Uploaded bail.pdf')).toBeNull();

    await fireEvent.press(screen.getByTestId('load-more-activity'));
    expect(await activity.findByText('Uploaded bail.pdf')).toBeTruthy();
    expect(calls(mock, 'GET', '/chambers/ch-1/members/u-2/activity').at(-1)!.url.searchParams.get('before')).toBe('cursor-1');
    await waitFor(() => expect(screen.queryByTestId('load-more-activity')).toBeNull());
  });
});

// ── Assignment ───────────────────────────────────────────────────────────

describe('assignment', () => {
  it('changes the responsible advocate and the case team', async () => {
    setSelectedPractice('ch-1');
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0, hearings: 0, tasks: 0 } });
      if (method === 'PUT' && path === '/cases/case-1/assignment') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } });
      return undefined;
    });
    await open('/advocate/cases/case-1');

    const team = within(await screen.findByTestId('case-team'));
    expect(team.getByTestId('case-responsible-name')).toHaveTextContent('Asha Verma');
    expect(team.getByText('Rohan Mehta')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('change-team'));

    await fireEvent.press(within(screen.getByTestId('case-responsible')).getByRole('radio', { name: 'Priya Singh' }));
    // Priya is now responsible, so she is not offered for the team; Rohan stays, Asha joins.
    expect(screen.queryByTestId('team-u-3')).toBeNull();
    expect(screen.getByTestId('team-u-2').props.value).toBe(true);
    await fireEvent(screen.getByTestId(`team-${ME}`), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('save-team'));

    await waitFor(() => expect(lastBody(mock, 'PUT', '/cases/case-1/assignment')).toEqual({ advocate_id: 'u-3', team: ['u-2', ME] }));
    expect(headerOf(calls(mock, 'PUT', '/cases/case-1/assignment')[0], 'X-Practice')).toBe('ch-1');
  });

  it('hides the team section in an independent practice', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practices') return ok({ items: [independent], default: 'p-own' });
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase({ team: [] }), counts: { notes: 0, timeline: 0, documents: 0 } });
      return undefined;
    });
    await open('/advocate/cases/case-1');
    await screen.findByTestId('case-detail');
    await waitFor(() => expect(calls(mock, 'GET', '/practices').length).toBeGreaterThan(0));
    expect(screen.queryByTestId('case-team')).toBeNull();
    expect(calls(mock, 'GET', '/practice/members')).toHaveLength(0);
  });

  it('changes the responsible advocate of a client', async () => {
    setSelectedPractice('ch-1');
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient(), cases: [], invitations: [] });
      if (method === 'PUT' && path === '/clients/client-1/assignment') return ok({ client: makeClient({ advocate: { uuid: 'u-2', name: 'Rohan Mehta' } }), cases: [], invitations: [] });
      return undefined;
    });
    await open('/advocate/clients/client-1');

    const section = within(await screen.findByTestId('client-advocate'));
    await fireEvent.press(within(await section.findByTestId('client-responsible')).getByRole('radio', { name: 'Rohan Mehta' }));
    await fireEvent.press(screen.getByTestId('save-client-advocate'));
    await waitFor(() => expect(lastBody(mock, 'PUT', '/clients/client-1/assignment')).toEqual({ advocate_id: 'u-2' }));
  });

  it('assigns a new hearing to a member and shows the assignee', async () => {
    setSelectedPractice('ch-1');
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 0 } });
      if (method === 'POST' && path === '/cases/case-1/hearings') return ok({ hearing: makeHearing() }, 201);
      if (method === 'GET' && path === '/hearings/hearing-1') return ok({ hearing: makeHearing() });
      if (method === 'GET' && path === '/hearings/hearing-1/reminders') return ok({ items: [] });
      return undefined;
    });
    await open('/advocate/hearings/new?case=case-1');

    expect(await screen.findByTestId('hearing-form')).toBeTruthy();
    const picker = within(await screen.findByTestId('hearing-assignee'));
    expect(picker.getByRole('radio', { name: 'Not assigned' }).props.accessibilityState.checked).toBe(true);
    await pickValue('Hearing date', '2026-12-20');
    await fireEvent.press(picker.getByRole('radio', { name: 'Rohan Mehta' }));
    await fireEvent.press(screen.getByTestId('submit-hearing'));

    await waitFor(() => expect(lastBody(mock, 'POST', '/cases/case-1/hearings')).toMatchObject({ hearing_date: '2026-12-20', assigned_to: 'u-2' }));
    const detail = within(await screen.findByTestId('hearing-detail'));
    expect(detail.getByText('Assigned to')).toBeTruthy();
    expect(detail.getByText('Rohan Mehta')).toBeTruthy();
  });
});

// ── Dashboard widget ─────────────────────────────────────────────────────

describe('dashboard chambers widget', () => {
  it('shows invitations to answer, memberships and the current chamber’s workload', async () => {
    setSelectedPractice('ch-1');
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/dashboard/advocate') {
        return ok(
          dashboard('Verma Chambers', {
            invitations: [{ uuid: 'inv-1', chamber: { uuid: 'ch-9', name: 'Mishra Chambers' }, role: 'junior_advocate', expires_at: '2026-12-15T10:00:00+00:00' }],
            memberships: [{ uuid: 'ch-1', name: 'Verma Chambers', role: 'owner' }],
            current: { uuid: 'ch-1', name: 'Verma Chambers', members: 3, pending_invitations: 1, workload },
          }),
        );
      }
      if (method === 'POST' && path === '/chamber-invitations/inv-1/accept') return ok({ practice: chamberPractice({ uuid: 'ch-9' }) });
      return undefined;
    });
    await open('/advocate');

    const widget = within(await screen.findByTestId('widget-chambers'));
    expect(widget.getByText('1 invitation waiting')).toBeTruthy();
    expect(widget.getByText('Mishra Chambers')).toBeTruthy();
    expect(widget.getByTestId('membership-ch-1')).toBeTruthy();
    expect(widget.getByTestId('workload-u-2')).toBeTruthy();
    expect(widget.getByTestId('stat-current-members')).toHaveTextContent(/3/);

    const before = calls(mock, 'GET', '/dashboard/advocate').length;
    await fireEvent.press(widget.getByTestId('accept-inv-1'));
    await waitFor(() => expect(calls(mock, 'POST', '/chamber-invitations/inv-1/accept')).toHaveLength(1));
    await waitFor(() => expect(calls(mock, 'GET', '/dashboard/advocate').length).toBeGreaterThan(before));
  });

  it('hides quick actions the user may not use in the selected practice', async () => {
    setSelectedPractice('ch-1');
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practices') return ok({ items: [independent, chamberPractice({ role: 'junior_advocate', permissions: JUNIOR })], default: 'p-own' });
      if (method === 'GET' && path === '/dashboard/advocate') return ok(dashboard('Verma Chambers'));
      return undefined;
    });
    await open('/advocate');
    expect(await screen.findByTestId('widget-chambers')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('action-new_case')).toBeNull());
    expect(screen.getByTestId('action-schedule_hearing')).toBeTruthy();
    expect(screen.getByTestId('action-upload_document')).toBeTruthy();
    expect(within(screen.getByTestId('widget-chambers')).getByText(/not in a chamber yet/)).toBeTruthy();
  });
});

// ── Hindi ────────────────────────────────────────────────────────────────

describe('Hindi', () => {
  it('translates roles, permissions and sections', async () => {
    await act(() => i18n.changeLanguage('hi'));
    mockApi();
    await open('/advocate/settings/chambers/ch-1?tab=roles', makeUser(['advocate'], { name: 'Asha Verma', locale: 'hi' }));

    expect(await screen.findByTestId('chamber-roles')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'भूमिकाएँ' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'ऑडिट लॉग' })).toBeTruthy();
    expect(screen.getByTestId('my-chamber-role')).toHaveTextContent('स्वामी');
    const section = within(await screen.findByTestId('role-senior_advocate'));
    expect(screen.getByRole('radio', { name: 'वरिष्ठ अधिवक्ता' })).toBeTruthy();
    expect(section.getByText('काम सौंपें')).toBeTruthy();
    expect(section.getByText('केस, क्लाइंट, सुनवाई और कार्य दूसरे सदस्यों को सौंपें।')).toBeTruthy();
  });
});
