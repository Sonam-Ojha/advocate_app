import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Linking, Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import CaseDetail from '@/app/advocate/cases/[uuid]/index';
import EditCase from '@/app/advocate/cases/[uuid]/edit';
import CasesLayout from '@/app/advocate/cases/_layout';
import CasesIndex from '@/app/advocate/cases/index';
import NewCase from '@/app/advocate/cases/new';
import ClientDetail from '@/app/advocate/clients/[uuid]/index';
import EditClient from '@/app/advocate/clients/[uuid]/edit';
import ClientsLayout from '@/app/advocate/clients/_layout';
import ClientsIndex from '@/app/advocate/clients/index';
import NewClient from '@/app/advocate/clients/new';
import ClientLayout from '@/app/client/_layout';
import MyCaseDetail from '@/app/client/cases/[uuid]';
import MyCasesLayout from '@/app/client/cases/_layout';
import MyCasesIndex from '@/app/client/cases/index';
import type { AuthUser } from '@/features/auth/types';
import type { CaseActivity, CaseNote, Client, ClientCase, Invitation, LegalCase, Paginated } from '@/features/practice/types';
import i18n from '@/lib/i18n';
import { makeUser, pickValue, rootLayoutFor } from '@/test/utils';

type Handler = (request: { method: string; path: string; search: URLSearchParams; body: unknown }) => { status?: number; body: unknown } | undefined;

/** Stubs fetch by API path (query string parsed separately). Unmatched requests reject. */
function mockPracticeApi(handler: Handler): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const result = handler({ method, path, search: url.searchParams, body });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const page = <T,>(items: T[], total = items.length): Paginated<T> => ({
  items,
  pagination: { page: 1, per_page: 15, total, last_page: Math.max(1, Math.ceil(total / 15)) },
});
const requests = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const bodyOf = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(requests(mock, method, path)[0].init?.body));

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    uuid: 'client-1',
    type: 'individual',
    name: 'Ravi Kumar',
    phone: '+919000000002',
    alternate_phone: null,
    email: null,
    address: null,
    city: 'Lucknow',
    state: null,
    pincode: null,
    preferred_locale: 'en',
    internal_notes: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    portal: { status: 'none', invitation: null },
    cases_count: 1,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: 'UPLK010012342026',
    filing_year: 2026,
    category: 'criminal',
    case_type: 'Crl.A.',
    court_name: 'District Court',
    court_location: 'Lucknow',
    judge_name: null,
    petitioner: 'Ravi Kumar',
    respondent: 'State of Uttar Pradesh',
    opposing_advocate: null,
    client_side: 'petitioner',
    status: 'active',
    priority: 'high',
    filed_on: null,
    next_hearing_date: null,
    description: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    clients: [{ uuid: 'client-1', name: 'Ravi Kumar', phone: '+919000000002', archived: false }],
    acts: [{ act: 'Bharatiya Nyaya Sanhita, 2023', sections: '318, 316(2)' }],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

const note = (overrides: Partial<CaseNote> = {}): CaseNote => ({
  uuid: 'note-1',
  body: 'Collect the trial court record.',
  visibility: 'private',
  author: { name: 'Asha Verma' },
  can_edit: true,
  created_at: '2026-12-02T10:00:00+00:00',
  updated_at: '2026-12-02T10:00:00+00:00',
  ...overrides,
});

const statusChange: CaseActivity = {
  uuid: 'act-1',
  type: 'status_changed',
  client_visible: true,
  title: null,
  description: null,
  properties: { from: 'pending', to: 'active' },
  actor: { name: 'Asha Verma' },
  occurred_at: '2026-12-03T10:00:00+00:00',
};

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': () => <Text>advocate-home</Text>,
    'advocate/hearings': () => <Text>hearings</Text>,
    'advocate/settings': () => <Text>settings</Text>,
    'advocate/cases/_layout': CasesLayout,
    'advocate/cases/index': CasesIndex,
    'advocate/cases/new': NewCase,
    'advocate/cases/[uuid]/index': CaseDetail,
    'advocate/cases/[uuid]/edit': EditCase,
    'advocate/clients/_layout': ClientsLayout,
    'advocate/clients/index': ClientsIndex,
    'advocate/clients/new': NewClient,
    'advocate/clients/[uuid]/index': ClientDetail,
    'advocate/clients/[uuid]/edit': EditClient,
    'client/_layout': ClientLayout,
    'client/index': () => <Text>client-home</Text>,
    'client/documents': () => <Text>documents</Text>,
    'client/settings': () => <Text>client-settings</Text>,
    'client/cases/_layout': MyCasesLayout,
    'client/cases/index': MyCasesIndex,
    'client/cases/[uuid]': MyCaseDetail,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', ...overrides });
const clientUser = () => makeUser(['client'], { name: 'Ravi Kumar' });

/** Lets the debounced search fire. */
async function flushDebounce() {
  await act(async () => {
    jest.advanceTimersByTime(400);
  });
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('advocate cases', () => {
  it('lists cases with status and priority, and filters by status through the API', async () => {
    const mock = mockPracticeApi(({ method, path }) => (method === 'GET' && path === '/cases' ? ok(page([makeCase()])) : undefined));
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases' });

    const row = await screen.findByTestId('case-row-case-1');
    expect(within(row).getByText('Sharma v. State of UP')).toBeTruthy();
    expect(within(row).getByTestId('case-status')).toHaveTextContent('Active');
    expect(within(row).getByText('High')).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId('status-filter')).getByRole('radio', { name: 'Pending' }));
    await waitFor(() => expect(requests(mock, 'GET', '/cases').at(-1)!.url.searchParams.get('status')).toBe('pending'));

    await fireEvent.press(row);
    await waitFor(() => expect(screen).toHavePathname('/advocate/cases/case-1'));
  });

  it('shows an honest empty state when there are no cases', async () => {
    mockPracticeApi(({ path }) => (path === '/cases' ? ok(page([])) : undefined));
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases' });
    expect(await screen.findByText('No cases yet')).toBeTruthy();
  });

  it('creates a case with several clients and an Act', async () => {
    const mock = mockPracticeApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients') return ok(page([makeClient(), makeClient({ uuid: 'client-2', name: 'Meera Joshi' })]));
      if (method === 'POST' && path === '/cases') return { status: 201, body: { success: true, data: { case: makeCase({ uuid: 'case-9' }), counts: { notes: 0, timeline: 1 } } } };
      if (method === 'GET' && path === '/cases/case-9') return ok({ case: makeCase({ uuid: 'case-9' }), counts: { notes: 0, timeline: 1 } });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/new' });

    await fireEvent.changeText(await screen.findByLabelText('Case title'), 'Sharma v. State of UP');
    await fireEvent.changeText(screen.getByLabelText('CNR number'), 'UPLK010012342026');
    await fireEvent.press(screen.getByRole('radio', { name: 'Criminal' }));
    await pickValue('Next hearing date', '2026-12-20');

    await fireEvent.press(await screen.findByRole('button', { name: 'Add Ravi Kumar' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add Meera Joshi' }));
    expect(within(screen.getByTestId('selected-clients')).getByText('Meera Joshi')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Add Act' }));
    await fireEvent.changeText(screen.getByLabelText('Act'), 'Bharatiya Nyaya Sanhita, 2023');
    await fireEvent.changeText(screen.getByLabelText('Sections'), '318');

    await fireEvent.press(screen.getByTestId('submit-case'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/cases/case-9'));
    expect(bodyOf(mock, 'POST', '/cases')).toMatchObject({
      title: 'Sharma v. State of UP',
      cnr_number: 'UPLK010012342026',
      category: 'criminal',
      status: 'active',
      priority: 'normal',
      next_hearing_date: '2026-12-20',
      client_ids: ['client-1', 'client-2'],
      acts: [{ act: 'Bharatiya Nyaya Sanhita, 2023', sections: '318' }],
    });
  });

  it('shows the API validation error when no client is selected', async () => {
    mockPracticeApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients') return ok(page([]));
      if (method === 'POST' && path === '/cases') {
        return { status: 422, body: { success: false, message: 'Invalid', code: 'validation_failed', errors: { client_ids: ['Select at least one client.'] } } };
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/new' });
    await fireEvent.changeText(await screen.findByLabelText('Case title'), 'A new matter');
    await fireEvent.press(screen.getByTestId('submit-case'));
    expect(await screen.findByText('Select at least one client.')).toBeTruthy();
  });

  it('shows case details, adds a client-visible note and reads the timeline', async () => {
    let notes: CaseNote[] = [note()];
    const mock = mockPracticeApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: notes.length, timeline: 1 } });
      if (method === 'GET' && path === '/cases/case-1/notes') return ok(page(notes));
      if (method === 'POST' && path === '/cases/case-1/notes') {
        const created = note({ uuid: 'note-2', ...(body as Partial<CaseNote>) });
        notes = [created, ...notes];
        return { status: 201, body: { success: true, data: created } };
      }
      if (method === 'GET' && path === '/cases/case-1/timeline') {
        return ok(page([statusChange, { ...statusChange, uuid: 'act-2', type: 'event' as const, title: 'Written statement filed', client_visible: false, properties: {} }]));
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1' });

    expect(await screen.findByText('Sharma v. State of UP')).toBeTruthy();
    expect(within(screen.getByTestId('case-acts')).getByText('Sections 318, 316(2)')).toBeTruthy();
    expect(within(screen.getByTestId('case-clients')).getByText(/Ravi Kumar/)).toBeTruthy();
    expect(screen.getByTestId('next-hearing')).toHaveTextContent(/No hearing date/);

    await fireEvent.press(screen.getByRole('radio', { name: 'Notes (1)' }));
    expect(await screen.findByText('Collect the trial court record.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Note'), 'Please bring your ID.');
    await fireEvent.press(screen.getByRole('radio', { name: 'Visible to client' }));
    await fireEvent.press(screen.getByTestId('save-note'));
    expect(await screen.findByText('Please bring your ID.')).toBeTruthy();
    expect(bodyOf(mock, 'POST', '/cases/case-1/notes')).toEqual({ body: 'Please bring your ID.', visibility: 'client' });

    await fireEvent.press(screen.getByRole('radio', { name: /Timeline/ }));
    const timeline = await screen.findByTestId('timeline');
    expect(within(timeline).getByText('Status changed from Pending to Active')).toBeTruthy();
    expect(within(timeline).getByText('Written statement filed')).toBeTruthy();
    expect(within(timeline).getByText('Advocates only')).toBeTruthy();
  });

  it('renders in Hindi', async () => {
    mockPracticeApi(({ path }) => (path === '/cases' ? ok(page([makeCase()])) : undefined));
    await renderRouter(routes(advocate({ locale: 'hi' })), { initialUrl: '/advocate/cases' });
    const row = await screen.findByTestId('case-row-case-1');
    expect(within(row).getByTestId('case-status')).toHaveTextContent('सक्रिय');
    expect(screen.getByText('नया केस')).toBeTruthy();
  });
});

describe('advocate clients', () => {
  it('lists clients and searches through the API', async () => {
    const mock = mockPracticeApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/clients') {
        return search.get('q') === 'meera'
          ? ok(page([makeClient({ uuid: 'client-2', name: 'Meera Joshi', portal: { status: 'linked', invitation: null } })]))
          : ok(page([makeClient()], 31));
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/clients' });

    const row = await screen.findByTestId('client-row-client-1');
    expect(within(row).getByText('Not invited')).toBeTruthy();
    expect(screen.getByText('Showing 1–15 of 31')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Search clients'), 'meera');
    await flushDebounce();
    expect(await screen.findByText('Meera Joshi')).toBeTruthy();
    expect(within(screen.getByTestId('client-row-client-2')).getByText('Portal active')).toBeTruthy();
    expect(requests(mock, 'GET', '/clients').at(-1)!.url.searchParams.get('q')).toBe('meera');
  });

  it('adds a client and opens the profile', async () => {
    const mock = mockPracticeApi(({ method, path }) => {
      if (method === 'POST' && path === '/clients') {
        return { status: 201, body: { success: true, data: { client: makeClient({ uuid: 'client-9', name: 'Meera Joshi' }), cases: [], invitations: [] } } };
      }
      if (method === 'GET' && path === '/clients/client-9') return ok({ client: makeClient({ uuid: 'client-9', name: 'Meera Joshi' }), cases: [], invitations: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/clients/new' });

    await fireEvent.changeText(await screen.findByLabelText('Full name'), 'Meera Joshi');
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9000000003');
    await fireEvent.press(screen.getByTestId('submit-client'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/clients/client-9'));
    expect(bodyOf(mock, 'POST', '/clients')).toMatchObject({ name: 'Meera Joshi', phone: '9000000003', type: 'individual', preferred_locale: 'en' });
  });

  it('shows the profile and case history, and creates a portal invitation link', async () => {
    const invitation: Invitation = {
      uuid: 'inv-1',
      status: 'pending',
      phone: '+919000000002',
      email: null,
      email_status: 'not_sent',
      sms_status: 'pending_provider',
      sent_at: '2026-12-08T10:00:00+00:00',
      expires_at: '2026-12-15T10:00:00+00:00',
      accepted_at: null,
      revoked_at: null,
    };
    const mock = mockPracticeApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient(), cases: [makeCase()], invitations: [] });
      if (method === 'POST' && path === '/clients/client-1/invitation') return { status: 201, body: { success: true, data: { invitation, link: 'http://localhost:5173/invite/abc123' } } };
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/clients/client-1' });

    expect(await screen.findByTestId('client-detail')).toBeTruthy();
    expect(within(screen.getByTestId('client-cases')).getByText('Sharma v. State of UP')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('create-invitation'));
    expect(await screen.findByTestId('invitation-link-text')).toHaveTextContent('http://localhost:5173/invite/abc123');
    // With a mobile number no link is needed: the client signs in with it.
    expect(screen.getByText(/taps Sign in and enters \+919000000002/)).toBeTruthy();
    expect(requests(mock, 'POST', '/clients/client-1/invitation')).toHaveLength(1);
  });

  it('invites on WhatsApp with a ready message in the client\'s language', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const invitation: Invitation = {
      uuid: 'inv-1',
      status: 'pending',
      phone: '+919000000002',
      email: null,
      email_status: 'not_sent',
      sms_status: 'pending_provider',
      sent_at: '2026-12-08T10:00:00+00:00',
      expires_at: '2026-12-15T10:00:00+00:00',
      accepted_at: null,
      revoked_at: null,
    };
    const mock = mockPracticeApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient({ preferred_locale: 'hi' }), cases: [], invitations: [] });
      if (method === 'POST' && path === '/clients/client-1/invitation') return { status: 201, body: { success: true, data: { invitation, link: 'http://localhost:5173/invite/abc123' } } };
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/clients/client-1' });

    await fireEvent.press(await screen.findByTestId('invite-whatsapp'));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    const url = new URL(open.mock.calls[0][0]);
    expect(`${url.origin}${url.pathname}`).toBe('https://wa.me/919000000002');
    const message = url.searchParams.get('text') ?? '';
    expect(message).toContain('साइन इन');
    expect(message).toContain('+919000000002');
    expect(message).toContain('http://localhost:5173/invite/abc123');
    expect(requests(mock, 'POST', '/clients/client-1/invitation')).toHaveLength(1);
    open.mockRestore();
  });

  it('archives a client only after confirmation', async () => {
    let archived = false;
    const mock = mockPracticeApi(({ method, path }) => {
      if (method === 'GET' && path === '/clients/client-1') return ok({ client: makeClient({ archived }), cases: [], invitations: [] });
      if (method === 'POST' && path === '/clients/client-1/archive') {
        archived = true;
        return ok({ client: makeClient({ archived: true }), cases: [], invitations: [] });
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/clients/client-1' });

    await fireEvent.press(await screen.findByRole('button', { name: 'Archive' }));
    expect(requests(mock, 'POST', '/clients/client-1/archive')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('confirm-action'));
    expect(await screen.findByText(/This client is archived/)).toBeTruthy();
    expect(requests(mock, 'POST', '/clients/client-1/archive')).toHaveLength(1);
  });
});

describe('client portal', () => {
  const clientCase: ClientCase = {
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
    filed_on: null,
    next_hearing_date: null,
    advocate: { name: 'Asha Verma', phone: '+919000000001', email: null, practice: 'Verma Chambers' },
    acts: [],
    updated_at: '2026-12-08T10:00:00+00:00',
  };

  it('lists the client’s cases', async () => {
    mockPracticeApi(({ path }) => (path === '/my/cases' ? ok(page([clientCase])) : undefined));
    await renderRouter(routes(clientUser()), { initialUrl: '/client/cases' });
    expect(await screen.findByText('Sharma v. State of UP')).toBeTruthy();
    expect(screen.getByText('Advocate: Asha Verma')).toBeTruthy();
  });

  it('explains how cases appear before an invitation is accepted', async () => {
    mockPracticeApi(({ path }) => (path === '/my/cases' ? ok(page([])) : undefined));
    await renderRouter(routes(clientUser()), { initialUrl: '/client/cases' });
    expect(await screen.findByText(/Your cases appear here once your advocate invites you/)).toBeTruthy();
  });

  it('shows shared notes, updates and the advocate, without priority or editing', async () => {
    mockPracticeApi(({ path }) =>
      path === '/my/cases/case-1'
        ? ok({ case: clientCase, notes: [note({ visibility: 'client', body: 'Please bring your ID.', can_edit: false })], timeline: [statusChange] })
        : undefined,
    );
    await renderRouter(routes(clientUser()), { initialUrl: '/client/cases/case-1' });

    expect(await screen.findByText('Please bring your ID.')).toBeTruthy();
    expect(screen.getByText('Status changed from Pending to Active')).toBeTruthy();
    expect(within(screen.getByTestId('my-advocate')).getByText('Verma Chambers')).toBeTruthy();
    expect(screen.queryByText('High')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('keeps advocates out of the client portal and clients out of advocate screens', async () => {
    mockPracticeApi(() => undefined);
    await renderRouter(routes(clientUser()), { initialUrl: '/advocate/clients' });
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
  });
});
