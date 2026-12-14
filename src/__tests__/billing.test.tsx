import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import SettingsLayout from '@/app/advocate/settings/_layout';
import SettingsIndex from '@/app/advocate/settings/index';
import History from '@/app/advocate/settings/subscription/history';
import Subscription from '@/app/advocate/settings/subscription/index';
import Payment from '@/app/advocate/settings/subscription/payments/[uuid]';
import Plans from '@/app/advocate/settings/subscription/plans';
import { Screen } from '@/components/Screen';
import type { AuthUser } from '@/features/auth/types';
import { bannerKind, formatMoney } from '@/features/billing/format';
import { billingRoutes } from '@/features/billing/routes';
import type { BillingInvoice, BillingPayment, BillingPlan, PlansResponse, SubscriptionAccess, SubscriptionResponse } from '@/features/billing/types';
import { openProtectedFile } from '@/features/documents/files';
import { ApiError, apiRequest } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import { makeUser, rootLayoutFor } from '@/test/utils';

// Protected files (invoice PDF, data export) are opened through the documents helper; its native modules are not under test here.
jest.mock('@/features/documents/files', () => ({ openProtectedFile: jest.fn(() => Promise.resolve()) }));
const openFile = openProtectedFile as jest.Mock;

// ── API stub ─────────────────────────────────────────────────────────────

interface ApiRequest {
  method: string;
  path: string;
  body: unknown;
}
type Result = { status?: number; body: unknown } | undefined;
type Handler = (request: ApiRequest) => Result;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const paged = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 } });

/** Stubs fetch with the test's handler. Unmatched requests reject, like an unreachable server. */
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

const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls.filter(([input, init]) => ((init as RequestInit | undefined)?.method ?? 'GET').toUpperCase() === method && new URL(String(input)).pathname.endsWith(path));

// ── Fixtures ─────────────────────────────────────────────────────────────

function access(overrides: Partial<SubscriptionAccess> = {}): SubscriptionAccess {
  return {
    enforced: true,
    mode: 'full',
    status: 'active',
    plan: { uuid: 'plan-1', code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    features: ['ai_assistant', 'legal_ai'],
    limits: { ai_daily_requests: 50, ai_monthly_requests: null, active_cases: null, clients: 200 },
    ends_at: '2027-03-10T06:30:00+00:00',
    grace_ends_at: null,
    days_left: 90,
    renewal_due: false,
    complimentary: null,
    ...overrides,
  };
}

const readOnly = (overrides: Partial<SubscriptionAccess> = {}) =>
  access({ mode: 'read_only', status: 'expired', features: [], ends_at: '2026-12-01T06:30:00+00:00', grace_ends_at: '2026-12-04T06:30:00+00:00', days_left: -9, renewal_due: true, ...overrides });

const lifetime = () =>
  access({ status: 'complimentary', plan: null, features: ['ai_assistant', 'legal_ai', 'chambers'], limits: {}, ends_at: null, days_left: null, complimentary: { type: 'lifetime', expires_at: null } });

const subscription = (state: SubscriptionAccess | null): SubscriptionResponse => ({
  access: state,
  subscription: null,
  payments: { gateway: 'mock', available: true, sandbox: true },
  grace_days: 3,
  reminder_days: [7, 3, 1],
});

function plan(overrides: Partial<BillingPlan> = {}): BillingPlan {
  return {
    uuid: 'plan-1',
    code: 'pro-monthly',
    name: 'Professional',
    description: 'For independent advocates.',
    billing_cycle: 'monthly',
    duration_months: 1,
    price_minor: 100000,
    discount_percent: 10,
    discount_minor: 10000,
    tax_minor: 16200,
    payable_minor: 106200,
    currency: 'INR',
    features: ['ai_assistant', 'legal_ai'],
    limits: { ai_daily_requests: 50, ai_monthly_requests: null, active_cases: null, clients: 200 },
    is_active: true,
    sort_order: 0,
    ...overrides,
  };
}

const yearly = () =>
  plan({ uuid: 'plan-2', code: 'pro-yearly', name: 'Professional Yearly', billing_cycle: 'yearly', duration_months: 12, price_minor: 1000000, discount_percent: 0, discount_minor: 0, tax_minor: 0, payable_minor: 1000000, features: ['ai_assistant', 'legal_ai', 'chambers'] });

const plans = (sandbox = true): PlansResponse => ({
  plans: [plan(), yearly()],
  payments: { gateway: sandbox ? 'mock' : 'none', available: sandbox, sandbox },
  trial_days: 14,
  grace_days: 3,
});

function payment(overrides: Partial<BillingPayment> = {}): BillingPayment {
  return {
    uuid: 'pay-1',
    status: 'created',
    purpose: 'new',
    gateway: 'mock',
    plan: { code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    base_minor: 100000,
    discount_minor: 10000,
    tax_minor: 16200,
    amount_minor: 106200,
    currency: 'INR',
    failure_code: null,
    paid_at: null,
    failed_at: null,
    created_at: '2026-12-10T04:30:00+00:00',
    invoice: null,
    ...overrides,
  };
}

const invoice = (): BillingInvoice => ({
  uuid: 'inv-1',
  number: 'INV-2026-000001',
  billed_name: 'Asha Verma',
  plan_name: 'Professional',
  billing_cycle: 'monthly',
  base_minor: 100000,
  discount_minor: 10000,
  tax_minor: 16200,
  amount_minor: 106200,
  currency: 'INR',
  period_start: '2026-12-10T06:30:00+00:00',
  period_end: '2027-01-10T06:30:00+00:00',
  issued_at: '2026-12-10T06:30:00+00:00',
  seller: { name: 'RisoDev', address: null, tax_id: null },
});

/** The billing endpoints with one access state; `extra` wins. */
const billingApi = (state: SubscriptionAccess | null, extra: Handler = () => undefined, sandbox = true) =>
  mockApi((request) => {
    const own = extra(request);
    if (own) return own;
    if (request.method === 'GET' && request.path === '/billing/subscription') return ok(subscription(state));
    if (request.method === 'GET' && request.path === '/billing/plans') return ok(plans(sandbox));
    return undefined;
  });

// ── Routes ───────────────────────────────────────────────────────────────

function stub(label: string) {
  function Stub() {
    return <Text>{label}</Text>;
  }
  return Stub;
}

/** An ordinary advocate screen: everything built on `Screen` carries the banner. */
function Dashboard() {
  return (
    <Screen testID="dashboard-screen">
      <Text>dashboard</Text>
    </Screen>
  );
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': stub('welcome-stub'),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': Dashboard,
    'advocate/cases': stub('cases'),
    'advocate/hearings': stub('hearings'),
    'advocate/clients': stub('clients'),
    'advocate/documents': stub('documents'),
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': SettingsIndex,
    'advocate/settings/subscription/index': Subscription,
    'advocate/settings/subscription/plans': Plans,
    'advocate/settings/subscription/history': History,
    'advocate/settings/subscription/payments/[uuid]': Payment,
  };
}

const advocate = (state: SubscriptionAccess | null | undefined, overrides: Partial<AuthUser> = {}) =>
  makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access'], ...(state === undefined ? {} : { subscription: state }), ...overrides });
const open = (url: string, user: AuthUser) => renderRouter(routes(user), { initialUrl: url });

beforeEach(() => openFile.mockClear());
afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

// ── Helpers ──────────────────────────────────────────────────────────────

describe('subscription helpers', () => {
  it('decides which banner an access state needs', () => {
    expect(bannerKind(null)).toBeNull();
    expect(bannerKind(access())).toBeNull();
    expect(bannerKind(access({ renewal_due: true, days_left: 3 }))).toBe('expiring');
    expect(bannerKind(access({ status: 'trial', renewal_due: true, days_left: 1 }))).toBe('trial_expiring');
    expect(bannerKind(access({ status: 'grace', renewal_due: true }))).toBe('grace');
    expect(bannerKind(readOnly())).toBe('read_only');
    // Never while enforcement is off or during complimentary access.
    expect(bannerKind(readOnly({ enforced: false }))).toBeNull();
    expect(bannerKind(access({ status: 'complimentary', renewal_due: true, complimentary: { type: 'temporary', expires_at: '2026-12-12T06:30:00+00:00' } }))).toBeNull();
  });

  it('formats money from minor units and builds the screen links in one place', () => {
    expect(formatMoney(106200, 'INR', 'en')).toBe('₹1,062.00');
    expect(billingRoutes.payment('pay-1')).toBe('/advocate/settings/subscription/payments/pay-1');
    expect(billingRoutes.history('invoices')).toBe('/advocate/settings/subscription/history?view=invoices');
  });
});

// ── Banner ───────────────────────────────────────────────────────────────

describe('subscription banner', () => {
  it('shows read-only mode on an advocate screen and leads to the subscription (never to a purchase)', async () => {
    billingApi(readOnly());
    await open('/advocate', advocate(readOnly()));

    const banner = await screen.findByTestId('subscription-banner-read_only');
    expect(within(banner).getByText('Read-only mode')).toBeTruthy();
    expect(within(banner).getByText(/Your subscription ended on 1 Dec 2026\./)).toBeTruthy();
    // The screen itself still opens: existing records stay readable.
    expect(screen.getByText('dashboard')).toBeTruthy();

    // Phase 17 D9: the banner explains and opens the subscription screen; it never asks for a payment.
    expect(within(banner).getByText('View subscription')).toBeTruthy();
    expect(within(banner).queryByText(/renew/i)).toBeNull();
    await fireEvent.press(within(banner).getByTestId('subscription-banner-action'));
    expect(await screen.findByTestId('subscription-screen')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/settings/subscription');
  });

  // One router per test: a second render in the same test leaves the first navigator's state behind.
  it('explains the grace period', async () => {
    const grace = access({ status: 'grace', renewal_due: true, ends_at: '2026-12-09T06:30:00+00:00', grace_ends_at: '2026-12-12T06:30:00+00:00', days_left: -1 });
    billingApi(grace);
    await open('/advocate', advocate(grace));
    const banner = await screen.findByTestId('subscription-banner-grace');
    expect(within(banner).getByText('Subscription ended')).toBeTruthy();
    expect(within(banner).getByText(/You keep full access until 12 Dec 2026/)).toBeTruthy();
  });

  it('warns about a trial that is about to end', async () => {
    const trial = access({ status: 'trial', plan: null, renewal_due: true, ends_at: '2026-12-13T06:30:00+00:00', days_left: 3 });
    billingApi(trial);
    await open('/advocate', advocate(trial));
    const banner = await screen.findByTestId('subscription-banner-trial_expiring');
    expect(within(banner).getByText('Your free trial ends in 3 days, on 13 Dec 2026.')).toBeTruthy();
    expect(within(banner).getByText('View subscription')).toBeTruthy();
  });

  it.each([
    ['enforcement is off', () => readOnly({ enforced: false, mode: 'full' })],
    ['the advocate has complimentary access', () => lifetime()],
  ])('stays silent while %s', async (_case, state) => {
    const mock = billingApi(state());
    await open('/advocate', advocate(state()));
    expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
    await waitFor(() => expect(calls(mock, 'GET', '/billing/subscription')).toHaveLength(1));
    expect(screen.queryByTestId(/^subscription-banner/)).toBeNull();
  });

  it('asks nothing and shows nothing for a session without a subscription state', async () => {
    // An older server, or a role without a subscription.
    const mock = billingApi(readOnly());
    await open('/advocate', advocate(undefined));
    expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
    expect(calls(mock, 'GET', '/billing/subscription')).toHaveLength(0);
    expect(screen.queryByTestId(/^subscription-banner/)).toBeNull();
  });

  it('reloads the access state when the server refuses a request with 402', async () => {
    let expired = false;
    const mock = billingApi(null, ({ method, path }) => {
      if (method === 'GET' && path === '/billing/subscription') return ok(subscription(expired ? readOnly() : access()));
      if (method === 'POST' && path === '/clients') {
        expired = true;
        return { status: 402, body: { success: false, code: 'subscription_read_only', message: 'Your account is in read-only mode.', meta: { status: 'expired' } } };
      }
      return undefined;
    });
    await open('/advocate', advocate(access()));
    expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
    await waitFor(() => expect(calls(mock, 'GET', '/billing/subscription')).toHaveLength(1));
    expect(screen.queryByTestId(/^subscription-banner/)).toBeNull();

    // Any write: the server decides, the app only reports it.
    await act(async () => {
      await expect(apiRequest('/clients', { method: 'POST', body: { name: 'New client' } })).rejects.toMatchObject({ status: 402, code: 'subscription_read_only' } satisfies Partial<ApiError>);
      jest.advanceTimersByTime(1);
    });

    expect(await screen.findByTestId('subscription-banner-read_only')).toBeTruthy();
    expect(calls(mock, 'GET', '/billing/subscription').length).toBeGreaterThan(1);
  });
});

// ── Status ───────────────────────────────────────────────────────────────

describe('subscription screen', () => {
  it('opens from Settings and shows the status, what is included and the data export', async () => {
    billingApi(access());
    await open('/advocate/settings', advocate(access()));

    const section = await screen.findByTestId('subscription-section');
    expect(within(section).getByText('Active')).toBeTruthy();
    await fireEvent.press(within(section).getByTestId('open-subscription'));
    expect(await screen.findByTestId('subscription-screen')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/settings/subscription');

    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('Your subscription is active until 10 Mar 2027.');
    const status = within(screen.getByTestId('subscription-status'));
    expect(status.getByText('Professional · Monthly')).toBeTruthy();
    expect(status.getByText('Full access')).toBeTruthy();
    // Phase 17: the end is a plain date (no countdown), and the plans are read-only information.
    expect(status.getByText('10 Mar 2027')).toBeTruthy();
    expect(within(status.getByTestId('open-plans')).getByText('View plans')).toBeTruthy();

    const features = within(screen.getByTestId('subscription-features'));
    expect(features.getByTestId('feature-ai_assistant-on')).toBeTruthy();
    expect(features.getByTestId('feature-chambers-off')).toBeTruthy();
    expect(features.getByLabelText('Chambers and team members: Not included')).toBeTruthy();
    expect(features.getByText('200')).toBeTruthy();
    expect(features.getAllByText('Unlimited')).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('export-data'));
    expect(await screen.findByText('Your data file is ready.')).toBeTruthy();
    expect(openFile).toHaveBeenCalledWith('/billing/export', 'practice-export.json');
  });

  it('describes read-only mode: nothing is deleted, export stays available', async () => {
    billingApi(readOnly());
    await open('/advocate/settings/subscription', advocate(readOnly()));

    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('Your subscription ended on 1 Dec 2026. Your account is in read-only mode.');
    expect(within(screen.getByTestId('read-only-notice')).getByText(/Reminders for hearings already scheduled continue, and nothing is deleted\./)).toBeTruthy();
    // Premium features are shown as not included while the account is read-only.
    expect(within(screen.getByTestId('subscription-features')).getByTestId('feature-ai_assistant-off')).toBeTruthy();
    expect(screen.getByTestId('export-data')).not.toBeDisabled();
    // The status is on the screen already: no banner on top of it.
    expect(screen.queryByTestId(/^subscription-banner/)).toBeNull();
  });

  it('shows lifetime complimentary access without any payment prompt', async () => {
    billingApi(lifetime());
    await open('/advocate/settings/subscription', advocate(lifetime()));

    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent('You have lifetime complimentary access to every feature. No payment is needed.');
    const status = within(screen.getByTestId('subscription-status'));
    expect(status.getByText('Lifetime complimentary')).toBeTruthy();
    expect(status.getByText('No end date')).toBeTruthy();
    expect(screen.queryByTestId('open-plans')).toBeNull();
    expect(within(screen.getByTestId('subscription-features')).getByTestId('feature-chambers-on')).toBeTruthy();
  });
});

// ── Plans and payment ────────────────────────────────────────────────────

// Phase 17 D9 (mobile store billing): plans are read-only in the app; there is no checkout and no sandbox payment.
describe('plans and payment', () => {
  it('compares plans without any purchase button', async () => {
    const mock = billingApi(readOnly({ plan: null }));
    await open('/advocate/settings/subscription/plans', advocate(readOnly({ plan: null })));

    const cards = await screen.findByTestId('plan-cards');
    expect(within(cards).getByTestId('plan-price-pro-monthly')).toHaveTextContent('₹1,062.00');
    const monthly = within(screen.getByTestId('plan-pro-monthly'));
    expect(monthly.getByText('10% off')).toBeTruthy();
    expect(monthly.getByText('Includes ₹162.00 tax')).toBeTruthy();
    expect(monthly.getByTestId('feature-chambers-off')).toBeTruthy();
    expect(within(screen.getByTestId('plan-pro-yearly')).getByTestId('feature-chambers-on')).toBeTruthy();
    expect(within(screen.getByTestId('plan-pro-yearly')).getByText('Yearly · 12 months')).toBeTruthy();
    expect(screen.getByText('New accounts get a free trial of 14 days.')).toBeTruthy();
    expect(screen.getByTestId('plans-app-note')).toHaveTextContent("Plan changes aren't available in the app yet.");

    expect(screen.queryByTestId(/^choose-plan/)).toBeNull();
    expect(screen.queryByTestId('sandbox-notice')).toBeNull();
    expect(calls(mock, 'POST', '/billing/checkout')).toHaveLength(0);
  });

  it('explains a failed payment without offering another attempt', async () => {
    const declined = payment({ status: 'failed', failure_code: 'payment_declined', failed_at: '2026-12-10T04:31:00+00:00' });
    billingApi(readOnly(), ({ method, path }) => (method === 'GET' && path === '/billing/payments/pay-1' ? ok({ payment: declined, access: readOnly() }) : undefined));
    await open('/advocate/settings/subscription/payments/pay-1', advocate(readOnly()));

    const result = within(await screen.findByTestId('payment-failed'));
    expect(result.getByText('Payment failed')).toBeTruthy();
    expect(result.getByText('The payment was declined. Your access has not changed and nothing was charged for this attempt.')).toBeTruthy();
    expect(screen.queryByTestId('try-again')).toBeNull();
  });

  it('shows an open payment as not completed, with no test buttons', async () => {
    billingApi(readOnly(), ({ method, path }) => (method === 'GET' && path === '/billing/payments/pay-2' ? ok({ payment: payment({ uuid: 'pay-2' }), access: readOnly() }) : undefined));
    await open('/advocate/settings/subscription/payments/pay-2', advocate(readOnly()));
    expect(await screen.findByTestId('payment-open')).toBeTruthy();
    expect(screen.queryByTestId('payment-sandbox')).toBeNull();
    expect(screen.queryByTestId('sandbox-succeed')).toBeNull();
  });

  it('tells an advocate with lifetime complimentary access that no plan is needed', async () => {
    billingApi(lifetime());
    await open('/advocate/settings/subscription/plans', advocate(lifetime()));
    expect(await screen.findByTestId('plans-lifetime')).toBeTruthy();
    expect(screen.queryByTestId('plans-app-note')).toBeNull();
  });
});

// ── History ──────────────────────────────────────────────────────────────

describe('payments and invoices', () => {
  const history: Handler = ({ method, path }) => {
    if (method !== 'GET') return undefined;
    if (path === '/billing/payments') {
      return ok(
        paged([
          payment({ status: 'paid', paid_at: '2026-12-10T06:30:00+00:00', invoice: { uuid: 'inv-1', number: 'INV-2026-000001' } }),
          payment({ uuid: 'pay-0', status: 'failed', failure_code: 'abandoned', failed_at: '2026-12-08T06:30:00+00:00' }),
        ]),
      );
    }
    if (path === '/billing/invoices') return ok(paged([invoice()]));
    if (path === '/billing/payments/pay-0') return ok({ payment: payment({ uuid: 'pay-0', status: 'failed', failure_code: 'abandoned' }), access: access() });
    return undefined;
  };

  it('lists payments, opens one, and opens an invoice PDF', async () => {
    billingApi(access(), history);
    await open('/advocate/settings/subscription/history', advocate(access()));

    const list = await screen.findByTestId('payment-list');
    const paid = within(within(list).getByTestId('payment-row-pay-1'));
    expect(paid.getByText('Paid')).toBeTruthy();
    expect(paid.getByText('₹1,062.00')).toBeTruthy();
    expect(paid.getByText('Invoice INV-2026-000001')).toBeTruthy();
    const failed = within(within(list).getByTestId('payment-row-pay-0'));
    expect(failed.getByText('Failed')).toBeTruthy();
    expect(failed.getByText('The payment was not completed.')).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId('history-view')).getByRole('radio', { name: 'Invoices' }));
    const row = within(await screen.findByTestId('invoice-inv-1'));
    expect(row.getByText('INV-2026-000001')).toBeTruthy();
    expect(row.getByText('Professional · Monthly')).toBeTruthy();
    expect(row.getByText(/10 Dec 2026 – 10 Jan 2027/)).toBeTruthy();
    await fireEvent.press(row.getByLabelText('Download invoice INV-2026-000001 as PDF'));
    await waitFor(() => expect(openFile).toHaveBeenCalledWith('/billing/invoices/inv-1/download', 'INV-2026-000001.pdf'));

    await fireEvent.press(within(screen.getByTestId('history-view')).getByRole('radio', { name: 'Payments' }));
    await fireEvent.press(await screen.findByTestId('payment-row-pay-0'));
    expect(await screen.findByTestId('payment-failed')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/settings/subscription/payments/pay-0');
  });

  it('opens on the invoices when asked to, and says when a file cannot be opened', async () => {
    billingApi(access(), history);
    openFile.mockRejectedValueOnce(new Error('no_viewer'));
    await open('/advocate/settings/subscription/history?view=invoices', advocate(access()));

    await fireEvent.press(await screen.findByTestId('open-invoice-inv-1'));
    expect(await screen.findByText('The file could not be opened. Please try again.')).toBeTruthy();
    expect(screen.queryByTestId('payment-list')).toBeNull();
  });
});

// ── Hindi ────────────────────────────────────────────────────────────────

describe('translations', () => {
  it('shows the subscription screens in Hindi', async () => {
    await act(() => i18n.changeLanguage('hi'));
    billingApi(readOnly());
    await open('/advocate', advocate(readOnly(), { locale: 'hi' }));

    const banner = await screen.findByTestId('subscription-banner-read_only');
    expect(within(banner).getByText('केवल-पठन मोड')).toBeTruthy();
    expect(within(banner).getByText('सदस्यता देखें')).toBeTruthy();
    await fireEvent.press(within(banner).getByTestId('subscription-banner-action'));

    expect(await screen.findByTestId('subscription-screen')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('open-plans'));
    expect(await screen.findByTestId('plan-cards')).toBeTruthy();
    expect(within(screen.getByTestId('plan-pro-monthly')).getByText('10% छूट')).toBeTruthy();
    expect(within(screen.getByTestId('plan-pro-monthly')).getAllByText('असीमित')).toHaveLength(2);
  });
});
