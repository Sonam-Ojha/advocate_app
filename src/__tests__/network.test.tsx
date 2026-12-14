import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import SettingsLayout from '@/app/advocate/settings/_layout';
import AdvocateProfile from '@/app/advocate/settings/network/advocates/[uuid]';
import FindAdvocates from '@/app/advocate/settings/network/find';
import ReferralDetail from '@/app/advocate/settings/network/referrals/[uuid]';
import NewReferral from '@/app/advocate/settings/network/referrals/new';
import type { AuthUser } from '@/features/auth/types';
import type { Practice } from '@/features/chambers/types';
import type { AdvocateCard, AdvocateDetail, NetworkOverview, ReferralDetail as Referral } from '@/features/network/types';
import i18n from '@/lib/i18n';
import { makeUser, rootLayoutFor } from '@/test/utils';

// Referral documents are opened and picked through the documents helper; its native modules are not under test here.
jest.mock('@/features/documents/files', () => ({
  openProtectedFile: jest.fn(() => Promise.resolve()),
  pickDocuments: jest.fn(() => Promise.resolve(null)),
  pickDocument: jest.fn(() => Promise.resolve(null)),
  pickImages: jest.fn(() => Promise.resolve(null)),
  takePhoto: jest.fn(() => Promise.resolve(null)),
  appendFile: jest.fn(),
}));

// ── API stub ─────────────────────────────────────────────────────────────

interface ApiCall {
  method: string;
  path: string;
  search: URLSearchParams;
}
type Result = { status?: number; body: unknown } | undefined;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const paged = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 } });

function mockApi(handler: (request: ApiCall) => Result): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const result = handler({ method, path, search: url.searchParams });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls.filter(([input, init]) => ((init as RequestInit | undefined)?.method ?? 'GET').toUpperCase() === method && new URL(String(input)).pathname.endsWith(path));

// What the referral form appends to its multipart body.
let appended: [string, unknown][] = [];
beforeEach(() => {
  appended = [];
  const original = FormData.prototype.append;
  jest.spyOn(FormData.prototype, 'append').mockImplementation(function (this: FormData, key: string, value: unknown, ...rest: unknown[]) {
    appended.push([key, value]);
    return (original as (...args: unknown[]) => void).call(this, key, value, ...rest);
  });
});
afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
});

// ── Fixtures ─────────────────────────────────────────────────────────────

const OWNER = ['cases.manage', 'documents.share', 'finances.view', 'finances.manage'];
const practice: Practice = {
  uuid: 'p-own',
  name: 'Asha Verma',
  type: 'individual_practice',
  role: 'owner',
  permissions: OWNER,
  is_default: true,
  members: 1,
} as Practice;

function card(overrides: Partial<AdvocateCard> = {}): AdvocateCard {
  return {
    uuid: 'adv-2',
    name: 'Meera Nair',
    headline: 'Civil and property matters',
    city: 'Lucknow',
    state: 'Uttar Pradesh',
    practice_areas: ['civil', 'family'],
    courts: ['Allahabad High Court'],
    practicing_since: 2012,
    experience_years: 14,
    availability: 'available',
    verification: { status: 'verified', verified: true },
    has_photo: false,
    photo_version: null,
    connection: { state: 'none', uuid: null },
    ...overrides,
  };
}

const detail = (overrides: Partial<AdvocateDetail> = {}): AdvocateDetail => ({
  ...card(),
  about: 'Practising in Lucknow since 2012.',
  availability_note: null,
  qualifications: ['LL.B., Lucknow University'],
  languages: ['Hindi', 'English'],
  office_address: null,
  contact: { phone: null, email: null, phone_visibility: 'connections', email_visibility: 'hidden' },
  ...overrides,
});

const overview: NetworkOverview = {
  profile: { is_listed: true, complete: true },
  connections: { connections: 1, received: 0, sent: 0 },
  referrals: { received_pending: 1, received_accepted: 0, received_total: 1, sent_pending: 0, sent_accepted: 0, sent_rejected: 0, sent_total: 0, completed: 0 },
  options: { practice_areas: ['civil', 'criminal', 'family'], availability: ['available', 'limited', 'unavailable'] },
};

function makeReferral(overrides: Partial<Referral> = {}): Referral {
  return {
    uuid: 'ref-1',
    reference: 'REF-2026-000012',
    direction: 'received',
    status: 'pending',
    title: 'Partition suit, Gomti Nagar property',
    case_reference: 'CS 45/2026',
    court: 'Civil Court, Lucknow',
    case_type: 'civil',
    from: card({ uuid: 'adv-3', name: 'Karan Mehta', verification: { status: 'unverified', verified: false } }),
    to: card({ uuid: 'adv-1', name: 'Asha Verma', connection: { state: 'self', uuid: null } }),
    files_count: 2,
    created_at: '2026-12-09T10:00:00+00:00',
    responded_at: null,
    closed_at: null,
    description: 'The client needs local counsel for the partition suit.',
    consent: { confirmed: true, confirmed_at: '2026-12-09T10:00:00+00:00', note: 'Agreed by phone' },
    response_note: null,
    files: null,
    linked_case: null,
    can: { respond: true, withdraw: false, complete: false, manage_files: false, open_files: false },
    events: [{ type: 'created', actor: 'Karan Mehta', by_me: false, at: '2026-12-09T10:00:00+00:00' }],
    ...overrides,
  } as Referral;
}

/** The answers every network screen needs; `extra` comes first. */
function networkApi(extra: (request: ApiCall) => Result = () => undefined) {
  return mockApi((request) => {
    const answer = extra(request);
    if (answer) return answer;
    const { method, path } = request;
    if (method !== 'GET') return undefined;
    if (path === '/practices') return ok({ items: [practice], default: 'p-own' });
    if (path === '/network') return ok(overview);
    if (path === '/network/advocates') {
      return ok(paged([card(), card({ uuid: 'adv-3', name: 'Karan Mehta', verification: { status: 'pending', verified: false }, availability: 'limited' })]));
    }
    if (path === '/network/advocates/adv-2') return ok(detail());
    if (path === '/network/connections') return ok({ ...paged([]), counts: overview.connections });
    return undefined;
  });
}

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
    'advocate/index': stub('home-stub'),
    'advocate/cases': stub('cases'),
    'advocate/hearings': stub('hearings'),
    'advocate/clients': stub('clients'),
    'advocate/documents': stub('documents'),
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': stub('settings-stub'),
    'advocate/settings/network/index': stub('network-home-stub'),
    'advocate/settings/network/find': FindAdvocates,
    'advocate/settings/network/advocates/[uuid]': AdvocateProfile,
    'advocate/settings/network/referrals/index': stub('referrals-stub'),
    'advocate/settings/network/referrals/new': NewReferral,
    'advocate/settings/network/referrals/[uuid]': ReferralDetail,
  };
}

const advocate = () => makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access'] });
const open = (url: string) => renderRouter(routes(advocate()), { initialUrl: url });

// ── Network ──────────────────────────────────────────────────────────────

describe('advocate network', () => {
  it('lists advocates and shows the verified badge only for verified profiles', async () => {
    networkApi();
    await open('/advocate/settings/network/find');

    const first = await screen.findByTestId('advocate-row-adv-2');
    expect(within(first).getByText('Meera Nair')).toBeTruthy();
    expect(within(first).getByTestId('verified-adv-2')).toBeTruthy();
    // A pending verification never shows a badge.
    const second = screen.getByTestId('advocate-row-adv-3');
    expect(within(second).queryByTestId('verified-adv-3')).toBeNull();
    expect(within(second).getByText('Limited availability')).toBeTruthy();
  });

  it('keeps contact details private and sends a connection request once', async () => {
    const mock = networkApi(({ method, path }) =>
      method === 'POST' && path === '/network/connections'
        ? ok({ uuid: 'con-1', status: 'pending', direction: 'sent', message: null, requested_at: null, responded_at: null, advocate: card() }, 201)
        : undefined,
    );
    await open('/advocate/settings/network/advocates/adv-2');

    const contact = await screen.findByTestId('advocate-contact');
    expect(within(contact).getByText('Shared with connections only')).toBeTruthy();
    expect(within(contact).getByText('Not shared')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('connect'));
    await fireEvent.press(await screen.findByTestId('send-request'));
    await waitFor(() => expect(calls(mock, 'POST', '/network/connections')).toHaveLength(1));
    const body = JSON.parse(String((calls(mock, 'POST', '/network/connections')[0][1] as RequestInit).body));
    expect(body).toMatchObject({ advocate: 'adv-2' });
  });
});

// ── Referrals ────────────────────────────────────────────────────────────

describe('case referrals', () => {
  it('sends nothing until the client’s consent is confirmed', async () => {
    const mock = networkApi(({ method, path }) => {
      if (method === 'POST' && path === '/referrals') return ok(makeReferral({ uuid: 'ref-9', direction: 'sent' }), 201);
      if (method === 'GET' && path === '/referrals/ref-9') {
        return ok(makeReferral({ uuid: 'ref-9', direction: 'sent', files: [], can: { respond: false, withdraw: true, complete: false, manage_files: true, open_files: true } }));
      }
      return undefined;
    });
    await open('/advocate/settings/network/referrals/new?advocate=adv-2');

    expect(await within(await screen.findByTestId('referral-recipient')).findByText('Meera Nair')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('referral-title'), 'Partition suit, Gomti Nagar property');
    await fireEvent.press(within(screen.getByTestId('referral-case-type')).getByText('Civil'));
    await fireEvent.changeText(screen.getByTestId('referral-description'), 'The client needs local counsel for the partition suit.');
    // Without the client's consent the button stays disabled and a press sends nothing.
    expect(screen.getByTestId('send-referral')).toBeDisabled();
    expect(screen.getByText("Confirm the client's consent before sending.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId('send-referral'));
    expect(calls(mock, 'POST', '/referrals')).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('consent-confirmed'));
    await fireEvent.press(screen.getByTestId('send-referral'));
    await waitFor(() => expect(calls(mock, 'POST', '/referrals')).toHaveLength(1));

    const sent = Object.fromEntries(appended);
    expect(sent).toMatchObject({ advocate: 'adv-2', case_type: 'civil', consent_confirmed: '1', title: 'Partition suit, Gomti Nagar property' });
    expect(await screen.findByTestId('referral-screen')).toBeTruthy();
  });

  it('keeps the documents closed until the receiving advocate accepts', async () => {
    let accepted = false;
    const accept = () =>
      makeReferral({
        status: 'accepted',
        can: { respond: false, withdraw: false, complete: false, manage_files: false, open_files: true },
        files: [{ uuid: 'file-1', title: 'sale-deed', extension: 'pdf', mime_type: 'application/pdf', size_bytes: 20480, from_case: true, added_at: null }],
      });
    const mock = networkApi(({ method, path }) => {
      if (method === 'GET' && path === '/referrals/ref-1') return ok(accepted ? accept() : makeReferral());
      if (method === 'POST' && path === '/referrals/ref-1/accept') {
        accepted = true;
        return ok(accept());
      }
      return undefined;
    });
    await open('/advocate/settings/network/referrals/ref-1');

    expect(within(await screen.findByTestId('files-locked')).getByText('2 documents are attached. You can open them after you accept the referral.')).toBeTruthy();
    expect(screen.queryByTestId('open-referral-file-file-1')).toBeNull();
    expect(within(screen.getByTestId('referral-events')).getByText(/Karan Mehta/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('response-note-input'), 'Happy to take this up.');
    await fireEvent.press(screen.getByTestId('accept-referral'));
    await waitFor(() => expect(calls(mock, 'POST', '/referrals/ref-1/accept')).toHaveLength(1));
    expect(JSON.parse(String((calls(mock, 'POST', '/referrals/ref-1/accept')[0][1] as RequestInit).body))).toEqual({ note: 'Happy to take this up.' });

    expect(await screen.findByTestId('open-referral-file-file-1')).toBeTruthy();
    expect(screen.queryByTestId('files-locked')).toBeNull();
    expect(screen.queryByTestId('referral-actions')).toBeNull();
  });

  it('shows the sender their own actions and never the accept button', async () => {
    networkApi(({ method, path }) =>
      method === 'GET' && path === '/referrals/ref-1'
        ? ok(
            makeReferral({
              direction: 'sent',
              from: card({ uuid: 'adv-1', name: 'Asha Verma', connection: { state: 'self', uuid: null } }),
              to: card(),
              files: [],
              linked_case: { uuid: 'case-1', title: 'Sharma v. Sharma' },
              can: { respond: false, withdraw: true, complete: false, manage_files: true, open_files: true },
              events: [{ type: 'created', actor: 'Asha Verma', by_me: true, at: '2026-12-09T10:00:00+00:00' }],
            }),
          )
        : undefined,
    );
    await open('/advocate/settings/network/referrals/ref-1');

    const actions = await screen.findByTestId('referral-actions');
    expect(within(actions).getByText('Withdraw referral')).toBeTruthy();
    expect(screen.queryByTestId('accept-referral')).toBeNull();
    expect(screen.getByTestId('referral-linked-case')).toBeTruthy();
    expect(screen.getByTestId('add-referral-file')).toBeTruthy();
  });
});
