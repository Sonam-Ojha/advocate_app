import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import CaseDetail from '@/app/advocate/cases/[uuid]/index';
import CasesLayout from '@/app/advocate/cases/_layout';
import HearingsLayout from '@/app/advocate/hearings/_layout';
import CourtRoom from '@/app/advocate/hearings/courts/[uuid]';
import HearingsIndex from '@/app/advocate/hearings/index';
import type { AuthUser } from '@/features/auth/types';
import { CourtTrackerWidget } from '@/features/courts/CourtWidget';
import { describePosition, formatAgo } from '@/features/courts/format';
import { buildReport } from '@/features/courts/screens/CourtRoomScreen';
import type { BoardRoom, CaseCourtRecord, CauseListItem, CourtEntry, CourtroomUpdate, CourtStatus, CourtTracking } from '@/features/courts/types';
import { describeActivity, todayIso } from '@/features/practice/format';
import type { CaseActivity, LegalCase } from '@/features/practice/types';
import i18n from '@/lib/i18n';
import { makeUser, rootLayoutFor } from '@/test/utils';

type Handler = (request: { method: string; path: string; search: URLSearchParams; body: unknown }) => { status?: number; body: unknown } | undefined;

/** Stubs fetch by API path (query string parsed separately). Unmatched requests reject. */
function mockApi(handler: Handler): jest.Mock {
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

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const requests = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const bodyOf = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(requests(mock, method, path).at(-1)!.init?.body));

const court = { uuid: 'court-1', name: 'Delhi High Court', type: 'high_court' as const, city: 'New Delhi', state: 'Delhi', is_active: true };
const roomRef = { uuid: 'room-1', name: 'Court No. 5', judge_name: 'Justice A. Rao', is_active: true, court };
const caseRef = { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' };

const makeUpdate = (overrides: Partial<CourtroomUpdate> = {}): CourtroomUpdate => ({
  uuid: 'update-1',
  status: 'in_progress',
  item_number: 12,
  case_reference: null,
  note: null,
  source: 'community',
  provider: null,
  provider_label: null,
  reported_by: { uuid: 'user-2', name: 'Meera Nair' },
  reported_at: new Date(Date.now() - 5 * 60_000).toISOString(),
  stale: false,
  ...overrides,
});

const makeRoom = (overrides: Partial<BoardRoom> = {}): BoardRoom => ({
  ...roomRef,
  current: makeUpdate(),
  my_items: [{ uuid: 'item-1', item_number: 15, case: caseRef, state: 'approaching', ahead: 3 }],
  ...overrides,
});

const makeCauseItem = (overrides: Partial<CauseListItem> = {}): CauseListItem => ({
  uuid: 'item-1',
  list_date: todayIso(),
  item_number: 15,
  notes: null,
  source: 'manual',
  provider: null,
  provider_label: null,
  case: caseRef,
  courtroom: roomRef,
  added_by: { uuid: 'user-1', name: 'Asha Verma' },
  updated_at: null,
  ...overrides,
});

const makeStatus = (overrides: Partial<CourtStatus> = {}): CourtStatus => ({
  today: todayIso(),
  timezone: 'Asia/Kolkata',
  provider: null,
  reporting: { mode: 'all', state: 'allowed' },
  approaching_items: 5,
  stale_minutes: 30,
  official: { cnr_search_url: 'https://services.ecourts.gov.in/ecourtindia_v6/', high_court_url: null, cause_list_url: null, sms_number: '9766899899', sms_prefix: 'ECOURTS' },
  ...overrides,
});

const makeEntry = (overrides: Partial<CourtEntry> = {}): CourtEntry => ({
  uuid: 'entry-1',
  kind: 'hearing',
  entry_date: '2026-11-20',
  title: 'Arguments',
  details: 'Part heard.',
  next_date: '2026-12-18',
  judge: null,
  order_url: null,
  document: null,
  source: 'manual',
  provider: null,
  provider_label: null,
  editable: true,
  added_by: { uuid: 'user-1', name: 'Asha Verma' },
  updated_at: null,
  ...overrides,
});

const makeTracking = (overrides: Partial<CourtTracking> = {}): CourtTracking => ({
  court_status: 'Pending',
  stage: 'Arguments',
  filing_number: null,
  registration_number: null,
  court_and_judge: null,
  first_hearing_date: null,
  next_hearing_date: '2026-12-18',
  decision_date: null,
  disposal_nature: null,
  source: 'manual',
  provider: null,
  provider_label: null,
  synced_at: null,
  last_sync_error: null,
  updated_by: { uuid: 'user-1', name: 'Asha Verma' },
  updated_at: '2026-12-09T08:00:00+00:00',
  ...overrides,
});

const makeRecord = (overrides: Partial<CaseCourtRecord> = {}): CaseCourtRecord => ({
  case: { ...caseRef, cnr_number: 'DLHC010012342024', court_name: 'Delhi High Court', archived: false, next_hearing_date: null },
  tracking: null,
  next_date_in_diary: null,
  hearings: [],
  orders: [],
  cause_list: [],
  provider: null,
  can_refresh: false,
  can_manage: true,
  ...overrides,
});

const legalCase: LegalCase = {
  uuid: 'case-1',
  title: 'Sharma v. State of UP',
  case_number: 'Crl.A. 12/2026',
  cnr_number: 'DLHC010012342024',
  filing_year: 2026,
  category: 'criminal',
  case_type: null,
  court_name: 'Delhi High Court',
  court_location: null,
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
  advocate: { uuid: 'adv-1', name: 'Asha Verma' },
  clients: [],
  acts: [],
  created_at: '2026-12-01T10:00:00+00:00',
  updated_at: '2026-12-01T10:00:00+00:00',
};

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': () => <Text>advocate-home</Text>,
    'advocate/clients': () => <Text>clients</Text>,
    'advocate/documents': () => <Text>documents</Text>,
    'advocate/settings': () => <Text>settings</Text>,
    'advocate/cases/_layout': CasesLayout,
    'advocate/cases/index': () => <Text>cases</Text>,
    'advocate/cases/[uuid]/index': CaseDetail,
    'advocate/hearings/_layout': HearingsLayout,
    'advocate/hearings/index': HearingsIndex,
    'advocate/hearings/courts/[uuid]': CourtRoom,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', ...overrides });

/** The case screen's own requests, plus whatever the test adds. */
const caseApi = (record: () => CaseCourtRecord, extra?: Handler) =>
  mockApi((request) => {
    const custom = extra?.(request);
    if (custom) return custom;
    const { method, path } = request;
    if (method !== 'GET') return undefined;
    if (path === '/cases/case-1') return ok({ case: legalCase, counts: { notes: 0, timeline: 0, documents: 0, hearings: 0, tasks: 0 } });
    if (path === '/cases/case-1/court') return ok(record());
    if (path === '/courts/status') return ok(makeStatus());
  });

afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
});

describe('court tracker rules', () => {
  const messages = { itemRequired: 'item', referenceInvalid: 'reference' };

  it('checks a board report before it is sent', () => {
    expect(buildReport({ status: 'in_progress', item: '', reference: '', note: '' }, messages).errors).toEqual({ item_number: 'item' });
    expect(buildReport({ status: 'in_progress', item: '0', reference: '', note: '' }, messages).errors).toEqual({ item_number: 'item' });
    // A case number must contain a digit: a party's name is refused.
    expect(buildReport({ status: 'in_progress', item: '', reference: 'Sharma versus State', note: '' }, messages).errors).toEqual({ case_reference: 'reference' });
    expect(buildReport({ status: 'in_progress', item: ' 14 ', reference: ' W.P.(C) 12/2026 ', note: ' ' }, messages).input).toEqual({
      status: 'in_progress',
      item_number: 14,
      case_reference: 'W.P.(C) 12/2026',
      note: null,
    });
    // A court that is not hearing matters has no item.
    expect(buildReport({ status: 'break', item: '14', reference: 'x', note: 'Lunch till 2:15' }, messages).input).toEqual({
      status: 'break',
      item_number: null,
      case_reference: null,
      note: 'Lunch till 2:15',
    });
  });

  it('describes positions, report age and the timeline entry', () => {
    const t = i18n.t.bind(i18n);
    expect(describePosition('approaching', 3, t)).toBe('3 items ahead');
    expect(describePosition('waiting', 1, t)).toBe('1 item ahead');
    expect(describePosition('now', 0, t)).toBe('Being heard now');
    expect(describePosition('unknown', null, t)).toBe('No update from this room');
    const now = Date.UTC(2026, 11, 10, 6, 0, 0);
    expect(formatAgo(new Date(now - 20_000).toISOString(), t, now)).toBe('just now');
    expect(formatAgo(new Date(now - 7 * 60_000).toISOString(), t, now)).toBe('7 min ago');
    expect(formatAgo(new Date(now - 125 * 60_000).toISOString(), t, now)).toBe('2 h ago');

    const activity = { type: 'court_record_updated', properties: { source: 'manual', what: 'order' } } as unknown as CaseActivity;
    expect(describeActivity(activity, t, 'en')).toBe('Court orders updated (Entered by hand)');
  });
});

describe('advocate: live court board', () => {
  it('shows the board in the Hearings tab with the source, reporter and my matters', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/courts/status') return ok(makeStatus());
      if (path === '/courts/board') return ok({ date: todayIso(), court: null, rooms: [makeRoom(), makeRoom({ uuid: 'room-2', name: 'Court No. 7', current: null, my_items: [] })] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings?view=court' });

    expect(await screen.findByTestId('court-view')).toBeTruthy();
    expect(within(screen.getByTestId('hearings-sections')).getByRole('radio', { name: 'Court' })).toBeChecked();
    expect(await screen.findByTestId('no-official-feed')).toHaveTextContent(/reported by advocates present in court/);

    const cards = await screen.findAllByTestId('room-card');
    expect(cards).toHaveLength(2);
    const first = within(cards[0]);
    expect(first.getByTestId('room-current')).toHaveTextContent('Item 12');
    expect(first.getByTestId('source-community')).toHaveTextContent('Reported by advocates');
    expect(first.getByText('by Meera Nair')).toBeTruthy();
    expect(first.getByText(/5 min ago/)).toBeTruthy();
    expect(within(first.getByTestId('my-items')).getByText(/Item 15 · Sharma v. State of UP/)).toBeTruthy();
    expect(first.getByTestId('board-position')).toHaveTextContent('3 items ahead');
    expect(within(cards[1]).getByText('No update for this room today.')).toBeTruthy();
    // The legend explains each source.
    expect(within(screen.getByTestId('source-legend')).getByText(/It is not from the court and may be late or wrong/)).toBeTruthy();
  });

  it('lists my cause list and flags an old report', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/courts/status') return ok(makeStatus());
      if (path === '/courts/board') return ok({ date: todayIso(), court: null, rooms: [makeRoom({ current: makeUpdate({ stale: true }), my_items: [] })] });
      if (path === '/courts/cause-list') {
        return ok({ from: todayIso(), to: todayIso(), today: todayIso(), items: [makeCauseItem({ current: makeUpdate(), state: 'approaching', ahead: 3 })] });
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings?view=court' });

    expect(await screen.findByTestId('update-stale')).toHaveTextContent('This update is old and may be out of date.');

    await fireEvent.press(within(screen.getByTestId('court-parts')).getByRole('radio', { name: 'My cause list' }));
    const item = within(await screen.findByTestId('cause-item'));
    expect(item.getByText(/Item 15 · Sharma v. State of UP · Crl.A. 12\/2026/)).toBeTruthy();
    expect(item.getByText('court is on Item 12')).toBeTruthy();
    expect(item.getByTestId('source-manual')).toHaveTextContent('Entered by hand');
    expect(item.getByTestId('board-position')).toHaveTextContent('3 items ahead');
    const range = requests(mock, 'GET', '/courts/cause-list').at(-1)!.url.searchParams;
    expect(range.get('from')).toBe(todayIso());
  });

  it('reports the next item from the court room screen', async () => {
    let room = { date: todayIso(), room: makeRoom(), history: [makeUpdate()] };
    const mock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/courts/status') return ok(makeStatus());
      if (method === 'GET' && path === '/courts/board/room-1') return ok(room);
      if (method === 'POST' && path === '/courts/board/room-1/updates') {
        const next = makeUpdate({ uuid: 'update-2', item_number: (body as { item_number: number }).item_number, reported_by: { uuid: 'user-1', name: 'Asha Verma' } });
        room = { ...room, room: makeRoom({ current: next }), history: [next, makeUpdate()] };
        return ok(room, 201);
      }
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/courts/room-1' });

    expect(await screen.findByTestId('court-room')).toBeTruthy();
    expect(within(screen.getByTestId('room-now')).getByTestId('room-current')).toHaveTextContent('Item 12');
    const form = within(await screen.findByTestId('report-form'));
    expect(form.getByText(/never a party's name/)).toBeTruthy();

    // Nothing entered: refused on the phone, nothing is sent.
    await fireEvent.press(form.getByTestId('report-submit'));
    expect(form.getByText('Enter the item number or the case number being heard.')).toBeTruthy();
    expect(requests(mock, 'POST', '/courts/board/room-1/updates')).toHaveLength(0);

    await fireEvent.press(form.getByTestId('report-next'));
    await waitFor(() => expect(requests(mock, 'POST', '/courts/board/room-1/updates')).toHaveLength(1));
    expect(bodyOf(mock, 'POST', '/courts/board/room-1/updates')).toEqual({ status: 'in_progress', item_number: 13, case_reference: null, note: null });
    expect(await screen.findByTestId('report-saved')).toHaveTextContent('Reported. Other advocates can see it now.');
    await waitFor(() => expect(within(screen.getByTestId('room-now')).getByTestId('room-current')).toHaveTextContent('Item 13'));
    expect(screen.getAllByTestId('room-update')).toHaveLength(2);
  });

  it('explains why an unapproved advocate cannot report', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/courts/status') return ok(makeStatus({ reporting: { mode: 'approved', state: 'approval_required' } }));
      if (method === 'GET' && path === '/courts/board/room-1') return ok({ date: todayIso(), room: makeRoom(), history: [] });
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/hearings/courts/room-1' });

    expect(await screen.findByTestId('reporting-notice')).toHaveTextContent(/Only approved advocates can report on the live board/);
    expect(screen.queryByTestId('report-form')).toBeNull();
  });
});

describe('advocate: court record of a case', () => {
  it('without a provider points to the official services and saves a status entered by hand', async () => {
    let current = makeRecord();
    const mock = caseApi(
      () => current,
      ({ method, path, body }) => {
        if (method === 'PUT' && path === '/cases/case-1/court') {
          // The court's next date (18 Dec) is kept from an earlier entry; only the status is typed here.
          current = makeRecord({ tracking: makeTracking({ court_status: (body as { court_status: string }).court_status }), next_date_in_diary: false });
          return ok(current);
        }
      },
    );
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1?tab=court' });

    const manual = within(await screen.findByTestId('court-manual'));
    expect(manual.getByText('Court data is entered by hand')).toBeTruthy();
    expect(manual.getByText('CNR number: DLHC010012342024')).toBeTruthy();
    expect(await screen.findByTestId('court-sms')).toHaveTextContent('Or send an SMS "ECOURTS DLHC010012342024" to 9766899899.');
    expect(screen.getByTestId('open-ecourts')).toBeTruthy();
    expect(screen.queryByTestId('court-refresh')).toBeNull();

    await fireEvent.press(screen.getByTestId('court-edit-status'));
    await fireEvent.changeText(screen.getByTestId('court-court_status'), 'Pending');
    await fireEvent.press(screen.getByTestId('court-save-status'));
    await waitFor(() => expect(requests(mock, 'PUT', '/cases/case-1/court')).toHaveLength(1));
    expect(bodyOf(mock, 'PUT', '/cases/case-1/court')).toMatchObject({ court_status: 'Pending', stage: null, next_hearing_date: null });

    const status = within(await screen.findByTestId('court-status'));
    expect(await status.findByTestId('source-manual')).toHaveTextContent('Entered by hand');
    expect(status.getByText(/Entered by Asha Verma/)).toBeTruthy();
    // The court's next date is not in the diary: offered, never scheduled automatically.
    expect(status.getByTestId('court-not-in-diary')).toHaveTextContent(/no hearing is scheduled for that day/);
    expect(status.getByTestId('court-schedule-hearing')).toBeTruthy();
  });

  it('with a provider fetches by CNR, labels the data and keeps provider entries read-only', async () => {
    const provider = { key: 'mock', label: 'Development sandbox', source: 'sandbox' as const };
    const sandbox = { source: 'sandbox' as const, provider: 'mock', provider_label: 'Development sandbox' };
    let current = makeRecord({ provider, can_refresh: true });
    const mock = caseApi(
      () => current,
      ({ method, path }) => {
        if (method === 'POST' && path === '/cases/case-1/court/refresh') {
          current = makeRecord({
            provider,
            can_refresh: true,
            tracking: makeTracking({ ...sandbox, synced_at: '2026-12-10T05:00:00+00:00', updated_by: null }),
            next_date_in_diary: true,
            hearings: [makeEntry({ uuid: 'entry-s', ...sandbox, editable: false, added_by: null }), makeEntry({ uuid: 'entry-m', title: 'Mention' })],
          });
          return ok(current);
        }
      },
    );
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1?tab=court' });

    const source = within(await screen.findByTestId('court-provider'));
    expect(source.getByText('Court data from Development sandbox')).toBeTruthy();
    expect(source.getByText(/This is a development sandbox: the data is invented/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('court-refresh'));
    await waitFor(() => expect(requests(mock, 'POST', '/cases/case-1/court/refresh')).toHaveLength(1));
    expect(await screen.findByTestId('court-refreshed')).toHaveTextContent('Court record updated.');

    expect(await within(screen.getByTestId('court-status')).findByTestId('source-sandbox')).toHaveTextContent('Sandbox test data');
    expect(screen.queryByTestId('court-not-in-diary')).toBeNull();
    expect(within(screen.getByTestId('court-entry-entry-s')).getByTestId('source-sandbox')).toBeTruthy();
    expect(screen.queryByTestId('edit-entry-entry-s')).toBeNull();
    expect(within(screen.getByTestId('court-entry-entry-m')).getByTestId('source-manual')).toBeTruthy();
    expect(screen.getByTestId('edit-entry-entry-m')).toBeTruthy();
  });

  it('shows the provider’s reason when a fetch fails', async () => {
    caseApi(
      () => makeRecord({ provider: { key: 'authorized_api', label: 'Authorized court data API', source: 'official' }, can_refresh: true }),
      ({ method, path }) => {
        if (method === 'POST' && path === '/cases/case-1/court/refresh') {
          return {
            status: 502,
            body: { success: false, message: 'The court data service could not provide this case.', code: 'court_refresh_failed', meta: { provider_error: 'case_not_found' } },
          };
        }
      },
    );
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/cases/case-1?tab=court' });

    await fireEvent.press(await screen.findByTestId('court-refresh'));
    const error = await screen.findByTestId('court-refresh-error');
    expect(error).toHaveTextContent(/The court data service could not provide this case\./);
    expect(error).toHaveTextContent(/The court data service has no case with this CNR number\./);
  });

  it('hides every write control from a member who may only read, and reads in Hindi', async () => {
    caseApi(() => makeRecord({ can_manage: false, tracking: makeTracking(), hearings: [makeEntry()], cause_list: [makeCauseItem()] }));
    await renderRouter(routes(advocate({ locale: 'hi' })), { initialUrl: '/advocate/cases/case-1?tab=court' });
    await act(() => i18n.changeLanguage('hi'));

    const section = within(await screen.findByTestId('case-court'));
    expect(section.getByText('न्यायालय का डेटा हाथ से दर्ज होता है')).toBeTruthy();
    expect(section.getByText('न्यायालय में सुनवाई का इतिहास')).toBeTruthy();
    expect(section.getAllByTestId('source-manual')[0]).toHaveTextContent('हाथ से दर्ज');
    for (const id of ['court-edit-status', 'add-cause-item', 'add-history', 'add-orders', 'edit-entry-entry-1']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });
});

describe('advocate dashboard: court tracker widget', () => {
  it('renders today’s matters with their position and the source note', async () => {
    await render(
      <CourtTrackerWidget
        data={{
          date: todayIso(),
          listed_today: 1,
          rooms_reporting_today: 1,
          reporting_state: 'allowed',
          items: [makeCauseItem({ current: makeUpdate(), state: 'now', ahead: 0 })],
        }}
      />,
    );
    expect(screen.getByTestId('court-listed-today')).toHaveTextContent('1');
    const item = within(screen.getByTestId('court-widget-item'));
    expect(item.getByText(/Item 15 · Sharma v. State of UP/)).toBeTruthy();
    expect(item.getByTestId('board-position')).toHaveTextContent('Being heard now');
    expect(item.getByTestId('source-community')).toBeTruthy();
    expect(screen.getByText('Board updates are reported by advocates in court, not by the court.')).toBeTruthy();
  });
});
