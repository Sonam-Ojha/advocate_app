import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateHome from '@/app/advocate/index';
import SettingsLayout from '@/app/advocate/settings/_layout';
import FeeDetail from '@/app/advocate/settings/finance/fees/[uuid]/index';
import FinanceHome from '@/app/advocate/settings/finance/index';
import PaymentDetail from '@/app/advocate/settings/finance/payments/[uuid]';
import NewPayment from '@/app/advocate/settings/finance/payments/new';
import ClientLayout from '@/app/client/_layout';
import MyFeeDetailRoute from '@/app/client/fees/[uuid]';
import MyFeesLayout from '@/app/client/fees/_layout';
import MyFeesIndex from '@/app/client/fees/index';
import ClientHome from '@/app/client/index';
import type { AuthUser } from '@/features/auth/types';
import type { Practice } from '@/features/chambers/types';
import type { AdvocateDashboardData, ClientDashboardData, Widget } from '@/features/dashboard/types';
import { openProtectedFile } from '@/features/documents/files';
import { feeTotals, hundredthsInput, lineAmount, parseHundredths, parseRupees, rupeesInput, toHundredths } from '@/features/finance/calc';
import { feeBadge, newRequestId } from '@/features/finance/format';
import type { ClientPayment, FeeDetail as Fee, FeesWidgetData, FinanceDashboard, MyFee, MyFeeDetail, MyFeeSummary, MyPayment } from '@/features/finance/types';
import { describeActivity, todayIso } from '@/features/practice/format';
import type { CaseActivity } from '@/features/practice/types';
import i18n from '@/lib/i18n';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, rootLayoutFor } from '@/test/utils';

// Invoices and receipts are opened through the documents helper; its native modules are not under test here.
jest.mock('@/features/documents/files', () => ({
  openProtectedFile: jest.fn(() => Promise.resolve()),
  pickDocuments: jest.fn(() => Promise.resolve(null)),
  pickDocument: jest.fn(() => Promise.resolve(null)),
  pickImages: jest.fn(() => Promise.resolve(null)),
  takePhoto: jest.fn(() => Promise.resolve(null)),
  appendFile: jest.fn(),
}));
const openFile = openProtectedFile as jest.Mock;

// ── API stub ─────────────────────────────────────────────────────────────

interface ApiCall {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}
type Result = { status?: number; body: unknown } | undefined;
type Handler = (request: ApiCall) => Result;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const refuse = (status: number, code: string, message: string) => ({ status, body: { success: false, message, code } });
const paged = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 } });

/** Stubs fetch with the test's handler. Unmatched requests reject, like an unreachable server. */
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

const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls.filter(([input, init]) => ((init as RequestInit | undefined)?.method ?? 'GET').toUpperCase() === method && new URL(String(input)).pathname.endsWith(path));
const bodies = (mock: jest.Mock, method: string, path: string) => calls(mock, method, path).map(([, init]) => JSON.parse(String((init as RequestInit).body)));

// ── Fixtures ─────────────────────────────────────────────────────────────

const OWNER = ['cases.manage', 'hearings.manage', 'documents.upload', 'finances.view', 'finances.manage'];
const practice = (permissions: string[] = OWNER): Practice => ({
  uuid: 'p-own',
  name: 'Asha Verma',
  type: 'individual_practice',
  role: permissions === OWNER ? 'owner' : 'junior_advocate',
  permissions,
  is_default: true,
  members: 1,
});
const practices = (permissions?: string[]) => ok({ items: [practice(permissions)], default: 'p-own' });

function makeFee(overrides: Partial<Fee> = {}): Fee {
  return {
    uuid: 'fee-1',
    number: 'INV/2026-27/0007',
    title: 'Bail application',
    fee_type: 'fixed',
    status: 'issued',
    payment_status: 'partially_paid',
    currency: 'INR',
    subtotal_minor: 2000000,
    discount_minor: 100000,
    tax_minor: 342000,
    total_minor: 2242000,
    paid_minor: 1000000,
    balance_minor: 1242000,
    issue_date: '2026-12-01',
    due_date: '2026-12-16',
    client: { uuid: 'client-1', name: 'Ravi Kumar' },
    case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
    last_reminded_at: null,
    created_at: '2026-12-01T09:00:00+00:00',
    tax_percent: 18,
    notes: 'Payable within 15 days.',
    private_notes: null,
    cancel_reason: null,
    items: [
      { description: 'Drafting and filing', quantity: 1, rate_minor: 1500000, amount_minor: 1500000 },
      { description: 'Appearance', quantity: 2, rate_minor: 250000, amount_minor: 500000 },
    ],
    payments: [{ uuid: 'pay-1', receipt_number: 'RCT/2026-27/0003', paid_on: '2026-12-05', method: 'upi', amount_minor: 1000000 }],
    client_advance_minor: 0,
    client_reachable: true,
    can: { edit: false, issue: false, delete: false, cancel: true, record_payment: true, apply_advance: false, remind: true },
    ...overrides,
  };
}

function makePayment(overrides: Partial<ClientPayment> = {}): ClientPayment {
  return {
    uuid: 'pay-9',
    receipt_number: 'RCT/2026-27/0004',
    amount_minor: 1242000,
    allocated_minor: 1242000,
    unallocated_minor: 0,
    currency: 'INR',
    method: 'cash',
    reference: null,
    paid_on: todayIso(),
    is_advance: false,
    notes: null,
    voided: null,
    client: { uuid: 'client-1', name: 'Ravi Kumar' },
    case: null,
    allocations: [{ fee: 'fee-1', number: 'INV/2026-27/0007', title: 'Bail application', amount_minor: 1242000 }],
    recorded_by: 'Asha Verma',
    created_at: '2026-12-10T09:00:00+00:00',
    ...overrides,
  };
}

function makeDashboard(overrides: Partial<FinanceDashboard> = {}): FinanceDashboard {
  return {
    period: { period: 'month', from: '2026-12-01', to: '2026-12-31' },
    summary: {
      from: '2026-12-01',
      to: '2026-12-31',
      currency: 'INR',
      fee_income_minor: 4500000,
      advance_received_minor: 500000,
      other_income_minor: 250000,
      income_minor: 4750000,
      expense_minor: 1230000,
      net_minor: 3520000,
      payments_count: 4,
      expense_by_category: [{ category: 'court_fees', custom_category: null, amount_minor: 1230000 }],
      income_by_category: [{ category: 'consultation', custom_category: null, amount_minor: 250000 }],
    },
    outstanding: { outstanding_minor: 1242000, unpaid_count: 2, overdue_minor: 300000, overdue_count: 1, advance_minor: 500000 },
    monthly: [
      { month: '2026-11', income_minor: 2000000, expense_minor: 500000, net_minor: 1500000 },
      { month: '2026-12', income_minor: 4750000, expense_minor: 1230000, net_minor: 3520000 },
    ],
    cases: [
      {
        case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
        billed_minor: 2242000,
        received_minor: 1000000,
        other_income_minor: 0,
        expense_minor: 230000,
        net_minor: 770000,
        pending_minor: 1242000,
      },
    ],
    recent: [
      { kind: 'payment', uuid: 'pay-1', direction: 'income', date: '2026-12-05', amount_minor: 1000000, label: 'RCT/2026-27/0003', category: 'client_fee', custom_category: null, party: 'Ravi Kumar', case: null },
      { kind: 'entry', uuid: 'entry-1', direction: 'expense', date: '2026-12-04', amount_minor: 230000, label: 'Court fee stamps', category: 'court_fees', custom_category: null, party: null, case: 'Sharma v. State of UP' },
    ],
    can_manage: true,
    ...overrides,
  };
}

const mySummary = (overrides: Partial<MyFeeSummary> = {}): MyFeeSummary => ({
  currency: 'INR',
  billed_minor: 2242000,
  paid_minor: 1000000,
  balance_minor: 1242000,
  overdue_minor: 0,
  owing_count: 1,
  next_due_date: '2026-12-16',
  ...overrides,
});

const myFee = (overrides: Partial<MyFee> = {}): MyFee => ({
  uuid: 'fee-1',
  number: 'INV/2026-27/0007',
  title: 'Bail application',
  fee_type: 'fixed',
  payment_status: 'partially_paid',
  currency: 'INR',
  total_minor: 2242000,
  paid_minor: 1000000,
  balance_minor: 1242000,
  issue_date: '2026-12-01',
  due_date: '2026-12-16',
  case: { uuid: 'case-1', title: 'Sharma v. State of UP' },
  practice: 'Verma Chambers',
  advocate: 'Asha Verma',
  ...overrides,
});

const myFeeDetail = (overrides: Partial<MyFeeDetail> = {}): MyFeeDetail => ({
  ...myFee(),
  notes: 'Payable within 15 days.',
  subtotal_minor: 2000000,
  discount_minor: 100000,
  tax_minor: 342000,
  tax_percent: 18,
  items: [{ description: 'Drafting and filing', quantity: 1, rate_minor: 2000000, amount_minor: 2000000 }],
  payments: [{ uuid: 'pay-1', receipt_number: 'RCT/2026-27/0003', paid_on: '2026-12-05', method: 'upi', amount_minor: 1000000 }],
  ...overrides,
});

const myPayment: MyPayment = {
  uuid: 'pay-1',
  receipt_number: 'RCT/2026-27/0003',
  amount_minor: 1000000,
  advance_minor: 0,
  currency: 'INR',
  method: 'upi',
  paid_on: '2026-12-05',
  case: null,
  invoices: ['INV/2026-27/0007'],
};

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
    'advocate/cases': stub('cases'),
    'advocate/hearings': stub('hearings'),
    'advocate/clients': stub('clients'),
    'advocate/documents': stub('documents'),
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': stub('settings-stub'),
    'advocate/settings/finance/index': FinanceHome,
    'advocate/settings/finance/fees/index': stub('fees-list-stub'),
    'advocate/settings/finance/fees/new': stub('new-fee-stub'),
    'advocate/settings/finance/fees/[uuid]/index': FeeDetail,
    'advocate/settings/finance/fees/[uuid]/edit': stub('edit-fee-stub'),
    'advocate/settings/finance/payments/index': stub('payments-list-stub'),
    'advocate/settings/finance/payments/new': NewPayment,
    'advocate/settings/finance/payments/[uuid]': PaymentDetail,
    'advocate/settings/finance/entries/index': stub('entries-stub'),
    'advocate/settings/finance/entries/new': stub('new-entry-stub'),
    'advocate/settings/finance/entries/[uuid]/index': stub('entry-stub'),
    'advocate/settings/finance/reports': stub('reports-stub'),
    'advocate/settings/finance/outstanding': stub('outstanding-stub'),
    'advocate/settings/finance/settings': stub('finance-settings-stub'),
    'client/_layout': ClientLayout,
    'client/index': ClientHome,
    'client/cases/_layout': SectionStack,
    'client/cases/index': stub('my-cases-stub'),
    'client/documents/_layout': SectionStack,
    'client/documents/index': stub('my-documents-stub'),
    'client/fees/_layout': MyFeesLayout,
    'client/fees/index': MyFeesIndex,
    'client/fees/[uuid]': MyFeeDetailRoute,
    'client/settings': stub('client-settings'),
  };
}

const advocate = () => makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access'] });
const client = () => makeUser(['client'], { name: 'Ravi Kumar', permissions: ['portal.client.access'] });
const open = (url: string, user: AuthUser) => renderRouter(routes(user), { initialUrl: url });

beforeEach(() => openFile.mockClear());
afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
});

// ── Rules ────────────────────────────────────────────────────────────────

describe('fee arithmetic (integers only)', () => {
  it('parses rupee amounts into paise without floating point', () => {
    expect(parseRupees('1500')).toBe(150000);
    expect(parseRupees('1500.5')).toBe(150050);
    expect(parseRupees('1500.50')).toBe(150050);
    expect(parseRupees(' 0.07 ')).toBe(7);
    // 1.15 × 100 is 114.99999999999999 as a float: the digits are used instead.
    expect(parseRupees('1.15')).toBe(115);
    expect(parseRupees('19.99')).toBe(1999);
    for (const bad of ['', ' ', '-5', '1,500', '12.345', '.5', '5.', 'abc', '1e3', '₹500']) expect(parseRupees(bad)).toBeNull();
    expect(parseHundredths('99999999999999999999')).toBeNull();
  });

  it('writes paise and hundredths back as field text', () => {
    expect(rupeesInput(150000)).toBe('1500');
    expect(rupeesInput(150050)).toBe('1500.50');
    expect(rupeesInput(7)).toBe('0.07');
    expect(hundredthsInput(300)).toBe('3');
    expect(hundredthsInput(150)).toBe('1.5');
    expect(hundredthsInput(125)).toBe('1.25');
    expect(toHundredths(1.15)).toBe(115);
    expect(toHundredths(18)).toBe(1800);
  });

  it('works out a line and the totals like the server (half-up)', () => {
    expect(lineAmount(100, 1500000)).toBe(1500000);
    expect(lineAmount(150, 333)).toBe(500); // 499.5 → 500
    expect(lineAmount(33, 1001)).toBe(330); // 330.33 → 330

    const totals = feeTotals(
      [
        { quantityHundredths: 100, rateMinor: 1500000 },
        { quantityHundredths: 200, rateMinor: 250000 },
      ],
      100000,
      1800,
    );
    expect(totals).toEqual({ subtotal_minor: 2000000, discount_minor: 100000, tax_minor: 342000, total_minor: 2242000 });

    // Tax is on what is left after the discount and rounds half-up to a whole paisa.
    expect(feeTotals([{ quantityHundredths: 100, rateMinor: 1005 }], 0, 1250)).toEqual({ subtotal_minor: 1005, discount_minor: 0, tax_minor: 126, total_minor: 1131 });
    expect(feeTotals([{ quantityHundredths: 100, rateMinor: 10000 }], 10000, 1800).tax_minor).toBe(0);
    expect(feeTotals([], 0, 1800)).toEqual({ subtotal_minor: 0, discount_minor: 0, tax_minor: 0, total_minor: 0 });
  });

  it('labels a fee only with what the server sent, and makes a request id per attempt', () => {
    expect(feeBadge({ status: 'issued', payment_status: 'overdue' })).toEqual({ key: 'overdue', tone: 'danger' });
    expect(feeBadge({ status: 'issued', payment_status: 'paid' })).toEqual({ key: 'paid', tone: 'success' });
    expect(feeBadge({ status: 'draft', payment_status: null })).toEqual({ key: 'draft', tone: 'neutral' });
    expect(feeBadge({ status: 'cancelled', payment_status: null }).key).toBe('cancelled');

    const first = newRequestId();
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newRequestId()).not.toBe(first);
  });

  it('describes fee and referral entries of the case timeline', () => {
    const t = i18n.t.bind(i18n);
    const entry = (type: string, properties: Record<string, unknown>) => ({ type, properties }) as unknown as CaseActivity;
    expect(describeActivity(entry('fee_recorded', { number: 'INV/2026-27/0007' }), t, 'en')).toContain('INV/2026-27/0007');
    expect(describeActivity(entry('fee_recorded', { kind: 'payment_recorded', number: 'RCT/2026-27/0003' }), t, 'en')).toContain('RCT/2026-27/0003');
    expect(describeActivity(entry('case_referred', { reference: 'REF-2026-0004', to: 'Meera Nair' }), t, 'en')).toContain('Meera Nair');
  });
});

// ── Advocate ─────────────────────────────────────────────────────────────

describe('advocate: fees and finance', () => {
  it('shows the figures and the monthly chart from the API', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/practices') return practices();
      if (path === '/finance/dashboard') return ok(makeDashboard());
    });
    await open('/advocate/settings/finance', advocate());

    const stats = within(await screen.findByTestId('finance-stats'));
    expect(stats.getByTestId('stat-income')).toHaveTextContent(/₹47,500\.00/);
    expect(stats.getByTestId('stat-expense')).toHaveTextContent(/₹12,300\.00/);
    expect(stats.getByTestId('stat-net')).toHaveTextContent(/₹35,200\.00/);
    expect(stats.getByTestId('stat-pending')).toHaveTextContent(/₹12,420\.00/);
    expect(stats.getByTestId('stat-pending')).toHaveTextContent(/2 invoices/);
    expect(stats.getByTestId('stat-overdue')).toHaveTextContent(/₹3,000\.00/);
    expect(stats.getByTestId('stat-overdue')).toHaveTextContent(/1 invoice/);
    expect(stats.getByTestId('stat-advance')).toHaveTextContent(/₹5,000\.00/);
    expect(calls(mock, 'GET', '/finance/dashboard')[0][0]).toContain('period=month');

    // The chart is plain views: one row a month, bars scaled to the largest amount, amounts as text.
    const chart = within(screen.getByTestId('monthly-chart'));
    const december = chart.getByTestId('chart-month-2026-12');
    expect(december).toHaveTextContent(/₹47,500\.00/);
    expect(december).toHaveTextContent(/₹12,300\.00/);
    expect(december.props.accessibilityLabel).toContain('₹47,500.00');
    expect(chart.getByTestId('bar-income-2026-12')).toHaveStyle({ width: '55%' });
    expect(chart.getByTestId('bar-income-2026-11')).toHaveStyle({ width: '23%' });
    expect(chart.getByTestId('bar-expense-2026-12')).toHaveStyle({ width: '14%' });

    const cases = within(screen.getByTestId('finance-case-case-1'));
    expect(cases.getByText('Sharma v. State of UP')).toBeTruthy();
    expect(cases.getByText('₹22,420.00')).toBeTruthy();
    expect(within(screen.getByTestId('finance-recent')).getByText('Court fee stamps')).toBeTruthy();
    expect(screen.getByTestId('new-fee')).toBeTruthy();
    expect(screen.getByTestId('open-reports')).toBeTruthy();
  });

  it('hides the write actions from a member who may only view', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/practices') return practices(['cases.manage', 'finances.view']);
      if (path === '/finance/dashboard') return ok(makeDashboard({ can_manage: false }));
    });
    await open('/advocate/settings/finance', advocate());

    expect(await screen.findByTestId('finance-stats')).toBeTruthy();
    expect(screen.queryByTestId('new-fee')).toBeNull();
    expect(screen.queryByTestId('record-advance')).toBeNull();
    expect(screen.queryByTestId('add-expense')).toBeNull();
  });

  it('shows a no-permission state, and no figures, to a member without finances.view', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/practices') return practices(['cases.manage', 'hearings.manage']);
      if (path === '/finance/dashboard') return { status: 403, body: { success: false, message: 'You do not have permission to do this in this practice.', code: 'permission_denied', meta: { permission: 'finances.view' } } };
    });
    await open('/advocate/settings/finance', advocate());

    const notice = within(await screen.findByTestId('finance-no-access'));
    expect(notice.getByText(/View fees and accounts/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('query-loading')).toBeNull());
    expect(screen.queryByTestId('finance-stats')).toBeNull();
    expect(screen.queryByTestId('monthly-chart')).toBeNull();
    expect(screen.queryByText(/₹/)).toBeNull();
  });

  it('shows only the actions the server allows on a fee', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/practices') return practices();
      if (path === '/finance/fees/fee-1') return ok(makeFee());
    });
    await open('/advocate/settings/finance/fees/fee-1', advocate());

    const summary = within(await screen.findByTestId('fee-summary'));
    expect(summary.getByTestId('fee-status')).toHaveTextContent('Partially paid');
    expect(summary.getByText('Ravi Kumar')).toBeTruthy();
    expect(screen.getByTestId('fee-total')).toHaveTextContent('₹22,420.00');
    expect(screen.getByTestId('fee-paid')).toHaveTextContent('₹10,000.00');
    expect(screen.getByTestId('fee-balance')).toHaveTextContent('₹12,420.00');

    const actions = within(screen.getByTestId('fee-actions'));
    expect(actions.getByTestId('record-payment')).toBeTruthy();
    expect(actions.getByTestId('remind-fee')).toBeTruthy();
    expect(actions.getByTestId('cancel-fee')).toBeTruthy();
    expect(actions.queryByTestId('issue-fee')).toBeNull();
    expect(actions.queryByTestId('edit-fee')).toBeNull();
    expect(actions.queryByTestId('apply-advance')).toBeNull();
    expect(actions.queryByText('Delete draft')).toBeNull();

    await fireEvent.press(screen.getByTestId('download-invoice'));
    expect(openFile).toHaveBeenCalledWith('/finance/fees/fee-1/pdf', 'invoice-INV/2026-27/0007.pdf');
    await fireEvent.press(screen.getByTestId('receipt-pay-1'));
    expect(openFile).toHaveBeenCalledWith('/finance/payments/pay-1/receipt', 'receipt-RCT/2026-27/0003.pdf');
  });

  it('offers a draft its own actions, and none that need an issued invoice', async () => {
    const draft = makeFee({
      number: null,
      status: 'draft',
      payment_status: null,
      paid_minor: 0,
      balance_minor: 2242000,
      payments: [],
      can: { edit: true, issue: true, delete: true, cancel: false, record_payment: false, apply_advance: false, remind: false },
    });
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practices') return practices();
      if (method === 'GET' && path === '/finance/fees/fee-1') return ok(draft);
      if (method === 'POST' && path === '/finance/fees/fee-1/issue') return ok(makeFee({ can: { ...draft.can, issue: false, edit: false, delete: false, record_payment: true } }));
    });
    await open('/advocate/settings/finance/fees/fee-1', advocate());

    const actions = within(await screen.findByTestId('fee-actions'));
    expect(screen.getByTestId('fee-status')).toHaveTextContent('Draft');
    expect(actions.getByTestId('issue-fee')).toBeTruthy();
    expect(actions.getByTestId('edit-fee')).toBeTruthy();
    expect(actions.queryByTestId('record-payment')).toBeNull();
    expect(actions.queryByTestId('remind-fee')).toBeNull();
    expect(actions.queryByTestId('cancel-fee')).toBeNull();
    // A draft has no paid / balance lines: nothing is owed before it is issued.
    expect(screen.queryByTestId('fee-balance')).toBeNull();

    await fireEvent.press(actions.getByTestId('issue-fee'));
    await fireEvent.press(screen.getByTestId('confirm-issue'));
    await waitFor(() => expect(calls(mock, 'POST', '/finance/fees/fee-1/issue')).toHaveLength(1));
    expect(bodies(mock, 'POST', '/finance/fees/fee-1/issue')[0]).toEqual({});
    expect(await screen.findByTestId('fee-done')).toHaveTextContent('The invoice was issued.');
  });

  it('explains why a reminder cannot be sent when the client has no portal account', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/practices') return practices();
      if (path === '/finance/fees/fee-1') return ok(makeFee({ client_reachable: false }));
    });
    await open('/advocate/settings/finance/fees/fee-1', advocate());

    expect(await screen.findByTestId('remind-unavailable')).toBeTruthy();
    expect(screen.getByTestId('remind-fee')).toBeDisabled();
  });

  it('records a payment with one request id across a retry', async () => {
    let attempts = 0;
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/practices') return practices();
      if (method === 'GET' && path === '/finance/fees/fee-1') return ok(makeFee());
      if (method === 'GET' && path === '/finance/payments/pay-9') return ok(makePayment());
      if (method === 'POST' && path === '/finance/payments') {
        attempts += 1;
        // The first answer is lost; the advocate presses the button again.
        return attempts === 1 ? undefined : ok(makePayment(), 201);
      }
    });
    await open('/advocate/settings/finance/payments/new?fee=fee-1', advocate());

    // The balance is offered as the amount; the advocate may change it.
    expect(await screen.findByTestId('payment-amount')).toHaveProp('value', '12420');
    await fireEvent.press(screen.getByTestId('save-payment'));
    expect(await screen.findByTestId('payment-error')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('save-payment'));
    expect(await screen.findByTestId('finance-payment-screen')).toBeTruthy();

    const sent = bodies(mock, 'POST', '/finance/payments');
    expect(sent).toHaveLength(2);
    expect(sent[0].request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[1].request_id).toBe(sent[0].request_id);
    expect(sent[1]).toMatchObject({ fee: 'fee-1', amount_minor: 1242000, method: 'cash', paid_on: todayIso() });
    expect(sent[1]).not.toHaveProperty('confirm_duplicate');
    expect(within(await screen.findByTestId('payment-summary')).getByText('RCT/2026-27/0004')).toBeTruthy();
  });

  it('asks before recording a payment that looks like a duplicate', async () => {
    const mock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/practices') return practices();
      if (method === 'GET' && path === '/finance/fees/fee-1') return ok(makeFee());
      if (method === 'GET' && path === '/finance/payments/pay-9') return ok(makePayment({ amount_minor: 500000, allocated_minor: 500000 }));
      if (method === 'POST' && path === '/finance/payments') {
        return (body as { confirm_duplicate?: boolean }).confirm_duplicate
          ? ok(makePayment({ amount_minor: 500000, allocated_minor: 500000 }), 201)
          : refuse(409, 'payment_duplicate', 'A payment of the same amount was already recorded for this client today.');
      }
    });
    await open('/advocate/settings/finance/payments/new?fee=fee-1', advocate());

    await fireEvent.changeText(await screen.findByTestId('payment-amount'), '5000');
    await fireEvent.press(within(screen.getByTestId('payment-method')).getByText('UPI'));
    await fireEvent.press(screen.getByTestId('save-payment'));

    // The server's own words, and nothing recorded yet.
    const duplicate = within(await screen.findByTestId('payment-duplicate'));
    expect(duplicate.getByText('A payment of the same amount was already recorded for this client today.')).toBeTruthy();
    expect(screen.queryByTestId('payment-error')).toBeNull();
    expect(screen.queryByTestId('finance-payment-screen')).toBeNull();

    await fireEvent.press(screen.getByTestId('record-anyway'));
    expect(await screen.findByTestId('finance-payment-screen')).toBeTruthy();

    const sent = bodies(mock, 'POST', '/finance/payments');
    expect(sent).toHaveLength(2);
    expect(sent[0]).not.toHaveProperty('confirm_duplicate');
    expect(sent[1]).toMatchObject({ confirm_duplicate: true, amount_minor: 500000, method: 'upi', request_id: sent[0].request_id });
  });

  it('does not send a payment without a valid amount', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/practices') return practices();
      if (path === '/finance/fees/fee-1') return ok(makeFee());
    });
    await open('/advocate/settings/finance/payments/new?fee=fee-1', advocate());

    await fireEvent.changeText(await screen.findByTestId('payment-amount'), '12.345');
    await fireEvent.press(screen.getByTestId('save-payment'));
    expect(await screen.findByText(/at most two decimals/)).toBeTruthy();
    expect(calls(mock, 'POST', '/finance/payments')).toHaveLength(0);

    // More than the balance is allowed: the rest is kept as the client's advance, and the screen says so.
    await fireEvent.changeText(screen.getByTestId('payment-amount'), '13000');
    expect(await screen.findByTestId('payment-extra')).toHaveTextContent(/₹580\.00/);
  });
});

// ── Client ───────────────────────────────────────────────────────────────

describe('client: fees (read-only)', () => {
  it('lists invoices and payments with the summary, and downloads a receipt', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/my/fees') return ok({ ...paged([myFee()]), summary: mySummary() });
      if (path === '/my/payments') return ok(paged([myPayment]));
    });
    await open('/client/fees', client());

    const summary = within(await screen.findByTestId('my-fees-summary'));
    expect(summary.getByTestId('stat-billed')).toHaveTextContent(/₹22,420\.00/);
    expect(summary.getByTestId('stat-paid')).toHaveTextContent(/₹10,000\.00/);
    expect(summary.getByTestId('stat-balance')).toHaveTextContent(/₹12,420\.00/);
    expect(summary.getByTestId('my-next-due')).toHaveTextContent(/16 Dec 2026/);
    expect(screen.getByTestId('pay-directly')).toBeTruthy();

    const row = within(screen.getByTestId('my-fee-fee-1'));
    expect(row.getByText('Bail application')).toBeTruthy();
    expect(row.getByTestId('fee-status')).toHaveTextContent('Partially paid');
    expect(row.getByText(/INV\/2026-27\/0007/)).toBeTruthy();

    // Nothing to pay, record or change: the screens only read.
    expect(screen.queryByTestId('record-payment')).toBeNull();
    expect(screen.queryByTestId('save-payment')).toBeNull();
    expect(screen.queryByText(/Pay now/i)).toBeNull();

    await fireEvent.press(within(screen.getByTestId('my-fees-view')).getByText('Receipts'));
    const payment = within(await screen.findByTestId('my-payment-pay-1'));
    expect(payment.getByText('RCT/2026-27/0003')).toBeTruthy();
    expect(payment.getByText(/INV\/2026-27\/0007/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('my-receipt-pay-1'));
    expect(openFile).toHaveBeenCalledWith('/my/payments/pay-1/receipt', 'receipt-RCT/2026-27/0003.pdf');
  });

  it('shows one invoice with its lines, totals and receipts', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/my/fees/fee-1') return ok(myFeeDetail());
    });
    await open('/client/fees/fee-1', client());

    const summary = within(await screen.findByTestId('my-fee-summary'));
    expect(summary.getByText('Bail application')).toBeTruthy();
    expect(summary.getByText('Asha Verma · Verma Chambers')).toBeTruthy();
    expect(within(screen.getByTestId('my-fee-items')).getByText('Drafting and filing')).toBeTruthy();
    expect(screen.getByTestId('my-fee-total')).toHaveTextContent('₹22,420.00');
    expect(screen.getByTestId('my-fee-balance')).toHaveTextContent('₹12,420.00');
    expect(within(screen.getByTestId('my-fee-payments')).getByText('RCT/2026-27/0003')).toBeTruthy();
    expect(screen.getByTestId('pay-directly')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('my-invoice-pdf'));
    expect(openFile).toHaveBeenCalledWith('/my/fees/fee-1/pdf', 'invoice-INV/2026-27/0007.pdf');
    await fireEvent.press(screen.getByTestId('my-fee-receipt-pay-1'));
    expect(openFile).toHaveBeenCalledWith('/my/payments/pay-1/receipt', 'receipt-RCT/2026-27/0003.pdf');
    // Only the client's own endpoints are used.
    expect(mock.mock.calls.every(([input]) => !new URL(String(input)).pathname.includes('/finance/'))).toBe(true);
  });

  it('says so when there is nothing to show yet', async () => {
    mockApi(({ method, path }) => {
      if (method !== 'GET') return undefined;
      if (path === '/my/fees') return ok({ ...paged([]), summary: mySummary({ billed_minor: 0, paid_minor: 0, balance_minor: 0, owing_count: 0, next_due_date: null }) });
    });
    await open('/client/fees', client());

    expect(await screen.findByTestId('my-fees-summary')).toBeTruthy();
    expect(screen.getByTestId('my-next-due')).toHaveTextContent(i18n.t('myFees.summary.nothingDue'));
    expect(screen.queryByTestId('my-fees-list')).toBeNull();
    expect(screen.getByText(i18n.t('myFees.emptyTitle'))).toBeTruthy();
  });
});

// ── Dashboard widgets ────────────────────────────────────────────────────

const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data });
const off = <T,>(module: 'billing' | 'court_tracker'): Widget<T> => ({ status: 'unavailable', module, data: null });

function advocateDashboard(fees: Widget<FeesWidgetData>): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: { uuid: 'p-own', name: 'Asha Verma', type: 'individual_practice', role: 'owner' },
    verification_status: 'verified',
    widgets: {
      cases: ready({ total: 0, active: 0, pending: 0, closed: 0, recent: [] }),
      hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
      tasks: ready({ open: 0, due_today: 0, overdue: 0, items: [] }),
      clients: ready({ total: 0, with_portal: 0, recent: [] }),
      documents: ready({ total: 0, this_week: 0, shared: 0, recent: [] }),
      chambers: ready({ invitations: [], memberships: [], current: null }),
      fees,
      court_tracker: off('court_tracker'),
      legal_ai: ready({ available: false, reason: 'disabled', conversations: 0, requests_today: 0, daily_request_limit: null, recent: [] }),
      notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
      account_setup: { status: 'ready', module: null, data: { completed: 4, total: 4, items: [] } },
    },
    quick_actions: [],
    generated_at: '2026-12-10T09:30:00+00:00',
  } as unknown as AdvocateDashboardData;
}

function clientDashboard(payments: Widget<MyFeeSummary>): ClientDashboardData {
  return {
    user: { name: 'Ravi Kumar' },
    widgets: {
      cases: ready({ linked: true, total: 0, items: [] }),
      next_hearing: ready({ hearing: null }),
      case_status: ready({ active: 0, pending: 0, closed: 0 }),
      documents: ready({ total: 0, recent: [] }),
      advocate: ready({ items: [] }),
      payments,
      notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
      account_setup: { status: 'ready', module: null, data: { completed: 2, total: 2, items: [] } },
    },
    generated_at: '2026-12-10T09:30:00+00:00',
  } as unknown as ClientDashboardData;
}

const advocateHome = (fees: Widget<FeesWidgetData>) =>
  mockApi(({ method, path }) => {
    if (method !== 'GET') return undefined;
    if (path === '/practices') return practices();
    if (path === '/dashboard/advocate') return ok(advocateDashboard(fees));
  });

describe('dashboard widgets', () => {
  it('shows what clients owe and this month on the advocate dashboard', async () => {
    advocateHome(
      ready({ can_view: true, currency: 'INR', outstanding_minor: 1242000, unpaid_count: 2, overdue_minor: 300000, overdue_count: 1, advance_minor: 0, received_this_month_minor: 4500000, expense_this_month_minor: 1230000 }),
    );
    await open('/advocate', advocate());

    const widget = within(await screen.findByTestId('widget-fees'));
    expect(widget.getByTestId('stat-outstanding')).toHaveTextContent(/₹12,420\.00/);
    expect(widget.getByTestId('stat-outstanding')).toHaveTextContent(/2 invoices/);
    expect(widget.getByTestId('stat-overdue')).toHaveTextContent(/₹3,000\.00/);
    expect(widget.getByTestId('stat-received')).toHaveTextContent(/₹45,000\.00/);
    expect(widget.getByTestId('stat-expenses')).toHaveTextContent(/₹12,300\.00/);
    expect(widget.getByTestId('open-finance')).toBeTruthy();
    expect(widget.queryByText('Coming in a later phase')).toBeNull();
  });

  it('shows no figures to a member who may not view the fees', async () => {
    advocateHome(ready({ can_view: false }));
    await open('/advocate', advocate());

    const widget = within(await screen.findByTestId('widget-fees'));
    expect(widget.getByTestId('fees-widget-no-access')).toBeTruthy();
    expect(widget.queryByTestId('fees-widget')).toBeNull();
    expect(widget.queryByText(/₹/)).toBeNull();
    expect(widget.queryByTestId('open-finance')).toBeNull();
  });

  it('keeps the honest notice while the fees widget is unavailable', async () => {
    advocateHome(off('billing'));
    await open('/advocate', advocate());

    const widget = within(await screen.findByTestId('widget-fees'));
    expect(widget.getByText('Coming in a later phase')).toBeTruthy();
    expect(widget.queryByTestId('fees-widget')).toBeNull();
    expect(widget.queryByText(/\d/)).toBeNull();
  });

  it('shows the client what is due, or the honest notice', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/dashboard/client' ? ok(clientDashboard(ready(mySummary({ overdue_minor: 242000 })))) : undefined));
    const view = await open('/client', client());

    const widget = within(await screen.findByTestId('widget-payments'));
    expect(widget.getByTestId('stat-balance')).toHaveTextContent(/₹12,420\.00/);
    expect(widget.getByTestId('stat-balance')).toHaveTextContent(/1 invoice/);
    expect(widget.getByTestId('stat-overdue')).toHaveTextContent(/₹2,420\.00/);
    expect(widget.getByTestId('payments-next-due')).toHaveTextContent(/16 Dec 2026/);
    expect(widget.getByTestId('open-my-fees')).toBeTruthy();
    view.unmount();
  });

  it('keeps the honest notice while the client payments widget is unavailable', async () => {
    mockApi(({ method, path }) => (method === 'GET' && path === '/dashboard/client' ? ok(clientDashboard(off('billing'))) : undefined));
    await open('/client', client());

    const widget = within(await screen.findByTestId('widget-payments'));
    expect(widget.getByText('Coming in a later phase')).toBeTruthy();
    expect(widget.queryByTestId('payments-widget')).toBeNull();
    expect(widget.queryByText(/\d/)).toBeNull();
  });
});
