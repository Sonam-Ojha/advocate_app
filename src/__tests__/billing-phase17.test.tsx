/**
 * Phase 17 subscription screens in the app (docs/SUBSCRIPTION_MANAGEMENT.md, docs/BILLING_AND_INVOICES.md): every access
 * state, the free actions (trial, free plan, cancel / undo), usage, payments / invoices / refunds, the banner, Hindi and the
 * tablet layout. Mobile store billing (D9): no purchase, no coupon entry, no checkout call and no outside payment text.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { StyleSheet, Text } from 'react-native';

import History from '@/app/advocate/settings/subscription/history';
import Subscription from '@/app/advocate/settings/subscription/index';
import Payment from '@/app/advocate/settings/subscription/payments/[uuid]';
import Plans from '@/app/advocate/settings/subscription/plans';
import Usage from '@/app/advocate/settings/subscription/usage';
import { Screen } from '@/components/Screen';
import type { AuthUser } from '@/features/auth/types';
import { bannerKind } from '@/features/billing/format';
import type {
  BillingInvoice,
  BillingPayment,
  BillingPlan,
  BillingRefund,
  PlansResponse,
  SubscriptionAccess,
  SubscriptionRecord,
  SubscriptionResponse,
  UsageResponse,
} from '@/features/billing/types';
import { openProtectedFile } from '@/features/documents/files';
import i18n from '@/lib/i18n';
import * as deviceLayout from '@/navigation/deviceLayout';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, mockApiHandler, requestsTo, rootLayoutFor, type ApiHandler } from '@/test/utils';

jest.mock('@/features/documents/files', () => ({ openProtectedFile: jest.fn(() => Promise.resolve()) }));
const openFile = openProtectedFile as jest.Mock;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const paged = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 } });

// ── Fixtures (shapes of the API) ─────────────────────────────────────────

function access(overrides: Partial<SubscriptionAccess> = {}): SubscriptionAccess {
  return {
    enforced: true,
    mode: 'full',
    status: 'active',
    plan: { uuid: 'plan-1', code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    features: ['ai_assistant', 'legal_ai', 'court_tracker'],
    limits: { active_cases: 50, clients: null, storage_mb: 1024 },
    ends_at: '2027-03-10T06:30:00+00:00',
    grace_ends_at: null,
    days_left: 88,
    renewal_due: false,
    complimentary: null,
    plan_version: { uuid: 'ver-1', version: 1 },
    subscription_status: 'active',
    cancel_at_period_end: false,
    scheduled_change: null,
    free_launch: null,
    ...overrides,
  };
}

function record(overrides: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  return {
    uuid: 'sub-1',
    status: 'active',
    source: 'payment',
    plan: { uuid: 'plan-1', code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    started_at: '2026-12-10T06:30:00+00:00',
    current_period_start: '2026-12-10T06:30:00+00:00',
    ends_at: '2027-03-10T06:30:00+00:00',
    trial_started_at: null,
    cancel_at_period_end: false,
    ...overrides,
  };
}

const response = (state: SubscriptionAccess | null, sub: SubscriptionRecord | null = record()): SubscriptionResponse => ({
  access: state,
  subscription: sub,
  payments: { gateway: 'none', available: false, sandbox: false },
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
    discount_percent: 0,
    discount_minor: 0,
    tax_minor: 0,
    payable_minor: 100000,
    currency: 'INR',
    features: ['ai_assistant', 'legal_ai'],
    limits: { active_cases: 50, clients: null },
    is_active: true,
    sort_order: 0,
    status: 'active',
    visibility: 'public',
    is_recommended: false,
    is_free: false,
    duration_unit: 'months',
    duration_days: null,
    fixed_discount_minor: 0,
    promo_label: null,
    trial_eligible: true,
    trial_days: null,
    ...overrides,
  };
}

const freePlan = () =>
  plan({ uuid: 'plan-free', code: 'starter', name: 'Starter', price_minor: 0, payable_minor: 0, is_free: true, features: [], limits: { active_cases: 10, clients: 10 } });
const teamPlan = () =>
  plan({ uuid: 'plan-2', code: 'team-yearly', name: 'Team', billing_cycle: 'yearly', duration_months: 12, payable_minor: 1000000, is_recommended: true, promo_label: 'Launch offer', features: ['ai_assistant', 'legal_ai', 'chambers'], limits: { active_cases: null, clients: null } });

const plans = (overrides: Partial<PlansResponse> = {}): PlansResponse => ({
  plans: [plan(), teamPlan(), freePlan()],
  payments: { gateway: 'none', available: false, sandbox: false },
  trial_days: 14,
  grace_days: 3,
  plans_visible: true,
  purchases_enabled: false,
  free_launch: false,
  ...overrides,
});

function payment(overrides: Partial<BillingPayment> = {}): BillingPayment {
  return {
    uuid: 'pay-1',
    status: 'paid',
    purpose: 'new',
    gateway: 'razorpay',
    plan: { code: 'pro-monthly', name: 'Professional', billing_cycle: 'monthly' },
    base_minor: 100000,
    discount_minor: 10000,
    tax_minor: 0,
    amount_minor: 80000,
    currency: 'INR',
    failure_code: null,
    paid_at: '2026-12-10T06:30:00+00:00',
    failed_at: null,
    created_at: '2026-12-10T06:29:00+00:00',
    invoice: { uuid: 'inv-1', number: 'INV-2026-000001' },
    coupon: { code: 'WELCOME10', discount_minor: 10000 },
    credit_minor: 0,
    refunded_minor: 0,
    refund_status: 'none',
    cancelled_at: null,
    can_cancel: false,
    ...overrides,
  };
}

function invoice(overrides: Partial<BillingInvoice> = {}): BillingInvoice {
  return {
    uuid: 'inv-1',
    number: 'INV-2026-000001',
    title: 'invoice_receipt',
    is_tax_invoice: false,
    billed_name: 'Asha Verma',
    plan_name: 'Professional',
    billing_cycle: 'monthly',
    base_minor: 100000,
    discount_minor: 20000,
    coupon_code: 'WELCOME10',
    tax_minor: 0,
    tax_label: 'Tax',
    tax_percent: 0,
    amount_minor: 80000,
    currency: 'INR',
    payment_status: 'paid',
    transaction_reference: 'pay_TEST123',
    period_start: '2026-12-10T06:30:00+00:00',
    period_end: '2027-01-10T06:30:00+00:00',
    issued_at: '2026-12-10T06:30:00+00:00',
    seller: { name: 'Seller', address: null, state: null, gstin: null, tax_id: null },
    credit_notes: [],
    ...overrides,
  };
}

const refund = (overrides: Partial<BillingRefund> = {}): BillingRefund => ({
  uuid: 'ref-1',
  type: 'partial',
  status: 'succeeded',
  amount_minor: 30000,
  currency: 'INR',
  credit_note_number: 'INV-CN-2026-000001',
  requested_at: '2026-12-11T06:30:00+00:00',
  succeeded_at: '2026-12-11T07:30:00+00:00',
  payment: { uuid: 'pay-1', invoice: 'INV-2026-000001' },
  ...overrides,
});

const usage = (overrides: Partial<UsageResponse> = {}): UsageResponse => ({
  usage: {
    active_cases: { used: 12, limit: 50, remaining: 38 },
    clients: { used: 30, limit: null, remaining: null },
    storage_mb: { used: 120, limit: 1024, remaining: 904 },
    upload_mb: { used: null, limit: 20, remaining: null },
    ai_daily_requests: { used: 5, limit: 5, remaining: 0 },
    ai_monthly_requests: { used: 40, limit: null, remaining: null },
    ai_monthly_tokens: { used: 12500, limit: 100000, remaining: 87500 },
    chamber_members: { used: 0, limit: null, remaining: null },
  },
  features: ['ai_assistant'],
  status: 'active',
  enforced: true,
  ...overrides,
});

// ── API and routes ───────────────────────────────────────────────────────

/** The billing endpoints: one subscription state, the plans and usage; `extra` wins. */
function billingApi(state: () => SubscriptionResponse, extra: ApiHandler = () => undefined, plansData: PlansResponse = plans()): jest.Mock {
  return mockApiHandler((request) => {
    const own = extra(request);
    if (own) return own;
    if (request.method !== 'GET') return undefined;
    if (request.path === '/billing/subscription') return ok(state());
    if (request.path === '/billing/plans') return ok(plansData);
    if (request.path === '/billing/usage') return ok(usage());
    return undefined;
  });
}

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
    'advocate/index': Dashboard,
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/subscription/index': Subscription,
    'advocate/settings/subscription/plans': Plans,
    'advocate/settings/subscription/usage': Usage,
    'advocate/settings/subscription/history': History,
    'advocate/settings/subscription/payments/[uuid]': Payment,
  };
}

const advocate = (state: SubscriptionAccess | null, overrides: Partial<AuthUser> = {}) =>
  makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access'], subscription: state, ...overrides });
const open = (url: string, user: AuthUser) => renderRouter(routes(user), { initialUrl: url });

/** Every text and label on the screen: D9 forbids purchase prompts and pointers to an outside payment page. */
type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null } | string | null;
function visibleText(node: Node | Node[]): string[] {
  if (node === null) return [];
  if (Array.isArray(node)) return node.flatMap(visibleText);
  if (typeof node === 'string') return [node];
  const label = node.props?.accessibilityLabel;
  return [...(typeof label === 'string' ? [label] : []), ...(node.children ?? []).flatMap(visibleText)];
}

function expectNoPurchase(mock: jest.Mock) {
  const text = visibleText(screen.toJSON() as Node | Node[]).join(' | ');
  expect(text).not.toMatch(/website|web site|\bpay\b|\bpay (now|online)|checkout|\bbuy\b|purchase|upgrade|renew now|enter (a )?coupon/i);
  expect(screen.queryByPlaceholderText(/coupon/i)).toBeNull();
  for (const path of ['/billing/checkout', '/billing/quote', '/simulate', '/verify', '/plan-change']) {
    expect(mock.mock.calls.filter(([input]) => new URL(String(input)).pathname.includes(path))).toHaveLength(0);
  }
}

const phone = () => jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(390, 844));
const tablet = () => jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(1024, 768));

beforeEach(() => openFile.mockClear());
afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
});

// ── Status ───────────────────────────────────────────────────────────────

describe('subscription status', () => {
  it.each<[string, () => SubscriptionAccess, string, string]>([
    [
      'free launch with its end date',
      () => access({ status: 'free_launch', plan: null, ends_at: null, subscription_status: null, free_launch: { paid_mode_starts_at: '2027-02-01T00:00:00+00:00' } }),
      'Free launch',
      'Free launch: you have free access until 1 Feb 2027. Nothing is charged automatically, and you will be told before anything changes.',
    ],
    ['a trial', () => access({ status: 'trial', plan: null, ends_at: '2026-12-26T06:30:00+00:00' }), 'Free trial', 'Your free trial runs until 26 Dec 2026. Nothing is charged when it ends.'],
    ['an active period', () => access(), 'Active', 'Your subscription is active until 10 Mar 2027.'],
    [
      'the grace period',
      () => access({ status: 'grace', ends_at: '2026-12-09T06:30:00+00:00', grace_ends_at: '2026-12-12T06:30:00+00:00' }),
      'Grace period',
      'Your subscription ended on 9 Dec 2026. You keep full access until 12 Dec 2026.',
    ],
    ['an expired period (read-only)', () => access({ status: 'expired', mode: 'read_only', features: [], ends_at: '2026-12-01T06:30:00+00:00' }), 'Expired', 'Your subscription ended on 1 Dec 2026. Your account is in read-only mode.'],
    ['a cancelled subscription', () => access({ status: 'cancelled', mode: 'read_only', ends_at: '2026-12-01T06:30:00+00:00' }), 'Cancelled', 'Your subscription was cancelled and ended on 1 Dec 2026. Your account is in read-only mode.'],
    ['a suspension', () => access({ status: 'suspended', mode: 'read_only' }), 'Suspended', 'Your subscription is suspended. Your account is in read-only mode.'],
    ['a refund', () => access({ status: 'refunded', mode: 'read_only' }), 'Refunded', 'Your subscription was refunded. Your account is in read-only mode.'],
    [
      'lifetime complimentary access with a plan',
      () => access({ status: 'complimentary', plan: null, ends_at: null, complimentary: { type: 'lifetime', expires_at: null, plan: { uuid: 'plan-2', code: 'team-yearly', name: 'Team' } } }),
      'Lifetime complimentary',
      'You have lifetime complimentary access with the Team plan. No payment is needed.',
    ],
    [
      'temporary complimentary access',
      () => access({ status: 'complimentary', plan: null, ends_at: null, complimentary: { type: 'temporary', expires_at: '2027-01-31T06:30:00+00:00', plan: null } }),
      'Temporary complimentary',
      'You have complimentary access to every feature until 31 Jan 2027. No payment is needed during this time.',
    ],
  ])('describes %s', async (_case, state, badge, text) => {
    const mock = billingApi(() => response(state()));
    await open('/advocate/settings/subscription', advocate(state()));
    expect(await screen.findByTestId('subscription-status-text')).toHaveTextContent(text);
    expect(within(screen.getByTestId('subscription-status')).getByTestId('access-badge')).toHaveTextContent(badge);
    expectNoPurchase(mock);
  });

  it('shows the complimentary plan entitlement and no plan prompt for lifetime access', async () => {
    const state = access({ status: 'complimentary', plan: null, ends_at: null, complimentary: { type: 'lifetime', expires_at: null, plan: { uuid: 'plan-2', code: 'team-yearly', name: 'Team' } } });
    billingApi(() => response(state, null));
    await open('/advocate/settings/subscription', advocate(state));
    const status = within(await screen.findByTestId('subscription-status'));
    expect(status.getByText('Includes')).toBeTruthy();
    expect(status.getByText('Team')).toBeTruthy();
    expect(status.getByText('No end date')).toBeTruthy();
    expect(screen.queryByTestId('open-plans')).toBeNull();
    expect(screen.queryByTestId('cancel-subscription')).toBeNull();
  });

  it('explains suspension: data stays, nothing is deleted', async () => {
    const state = access({ status: 'suspended', mode: 'read_only' });
    billingApi(() => response(state));
    await open('/advocate/settings/subscription', advocate(state));
    expect(within(await screen.findByTestId('suspended-notice')).getByText(/nothing is deleted/)).toBeTruthy();
    expect(screen.queryByTestId('cancel-subscription')).toBeNull();
  });

  it('shows a scheduled plan change as information only', async () => {
    const state = access({ scheduled_change: { plan: { uuid: 'plan-free', code: 'starter', name: 'Starter' }, at: '2027-03-10T06:30:00+00:00' } });
    billingApi(() => response(state));
    await open('/advocate/settings/subscription', advocate(state));
    expect(await screen.findByTestId('scheduled-change')).toHaveTextContent('Your plan changes to Starter on 10 Mar 2027.');
    expect(screen.getByTestId('plan-changes-note')).toHaveTextContent("Plan changes aren't available in the app yet.");
  });
});

// ── Free actions ─────────────────────────────────────────────────────────

describe('free subscription actions', () => {
  it('starts a free trial when the advocate is eligible', async () => {
    let state = access({ status: 'none', mode: 'read_only', plan: null, features: [], ends_at: null, subscription_status: null });
    let sub: SubscriptionRecord | null = null;
    const trial = access({ status: 'trial', plan: null, ends_at: '2026-12-26T06:30:00+00:00', subscription_status: 'trial' });
    const mock = billingApi(
      () => response(state, sub),
      ({ method, path }) => {
        if (method === 'POST' && path === '/billing/trial') {
          state = trial;
          sub = record({ status: 'trial', source: 'trial', plan: null, trial_started_at: '2026-12-12T06:30:00+00:00' });
          return ok({ access: trial, subscription: sub }, 201);
        }
        return undefined;
      },
    );
    await open('/advocate/settings/subscription', advocate(state));

    expect(within(await screen.findByTestId('trial-offer')).getByText('You can start a free trial of 14 days. Nothing is charged when it ends.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('start-trial'));
    await waitFor(() => expect(requestsTo(mock, 'POST', '/billing/trial')).toHaveLength(1));
    expect(requestsTo(mock, 'POST', '/billing/trial')[0].init?.body).toBeUndefined();
    expect(await screen.findByText('Your free trial has started.')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('subscription-status-text')).toHaveTextContent(/^Your free trial runs until 26 Dec 2026\./));
    expect(screen.queryByTestId('trial-offer')).toBeNull();
    expectNoPurchase(mock);
  });

  it('does not offer a trial during the free launch or after one was used', async () => {
    const state = access({ status: 'expired', mode: 'read_only', features: [] });
    billingApi(() => response(state, record({ status: 'expired', trial_started_at: '2026-10-01T00:00:00+00:00' })), undefined, plans({ plans: [plan()] }));
    await open('/advocate/settings/subscription', advocate(state));
    expect(await screen.findByTestId('subscription-manage')).toBeTruthy();
    expect(screen.queryByTestId('trial-offer')).toBeNull();
  });

  it('activates a free plan', async () => {
    const state = access({ status: 'expired', mode: 'read_only', features: [], ends_at: '2026-12-01T06:30:00+00:00', subscription_status: 'expired' });
    const mock = billingApi(
      () => response(state, record({ status: 'expired' })),
      ({ method, path }) =>
        method === 'POST' && path === '/billing/free-plan' ? ok({ access: access({ plan: { uuid: 'plan-free', code: 'starter', name: 'Starter', billing_cycle: 'monthly' } }), subscription: record() }) : undefined,
    );
    await open('/advocate/settings/subscription', advocate(state));

    expect(within(await screen.findByTestId('free-plan-starter')).getByText('The Starter plan is free.')).toBeTruthy();
    expect(screen.queryByTestId('free-plan-pro-monthly')).toBeNull();
    await fireEvent.press(screen.getByTestId('activate-free-starter'));
    await waitFor(() => expect(requestsTo(mock, 'POST', '/billing/free-plan')).toHaveLength(1));
    expect(JSON.parse(String(requestsTo(mock, 'POST', '/billing/free-plan')[0].init?.body))).toEqual({ plan: 'plan-free' });
    expect(await screen.findByText('Starter is now active.')).toBeTruthy();
  });

  it('cancels renewal after explaining it, then undoes the cancellation', async () => {
    let state = access();
    const mock = billingApi(
      () => response(state),
      ({ method, path }) => {
        if (path !== '/billing/cancel') return undefined;
        state = access({ cancel_at_period_end: method === 'POST' });
        return ok({ access: state, subscription: record({ cancel_at_period_end: method === 'POST' }) });
      },
    );
    await open('/advocate/settings/subscription', advocate(state));

    await fireEvent.press(await screen.findByTestId('cancel-subscription'));
    const dialog = within(await screen.findByTestId('cancel-dialog'));
    expect(dialog.getByText('Cancel your subscription?')).toBeTruthy();
    const explain = dialog.getByText(/^Renewal stops\./);
    expect(explain).toHaveTextContent(/You keep access until 10 Mar 2027\./);
    expect(explain).toHaveTextContent(/Nothing is refunded automatically\./);
    expect(explain).toHaveTextContent(/No data is deleted/);
    await fireEvent.press(dialog.getByTestId('cancel-dialog-confirm'));

    await waitFor(() => expect(requestsTo(mock, 'POST', '/billing/cancel')).toHaveLength(1));
    expect(await screen.findByText('Renewal cancelled. You keep access until 10 Mar 2027.')).toBeTruthy();
    expect(await screen.findByTestId('cancel-pending')).toBeTruthy();
    expect(screen.getByTestId('subscription-status-text')).toHaveTextContent(/^Renewal is cancelled\. You keep access until 10 Mar 2027/);
    expect(screen.queryByTestId('cancel-subscription')).toBeNull();

    await fireEvent.press(screen.getByTestId('undo-cancel'));
    await waitFor(() => expect(requestsTo(mock, 'DELETE', '/billing/cancel')).toHaveLength(1));
    expect(await screen.findByText('Your subscription will continue.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('cancel-pending')).toBeNull());
    expectNoPurchase(mock);
  });

  it('keeps the subscription when the dialog is dismissed', async () => {
    const mock = billingApi(() => response(access()));
    await open('/advocate/settings/subscription', advocate(access()));
    await fireEvent.press(await screen.findByTestId('cancel-subscription'));
    await fireEvent.press(await screen.findByTestId('cancel-dialog-cancel'));
    expect(requestsTo(mock, 'POST', '/billing/cancel')).toHaveLength(0);
  });

  it('shows the server refusal of a free action', async () => {
    const state = access({ status: 'none', mode: 'read_only', plan: null, features: [], ends_at: null });
    billingApi(
      () => response(state, null),
      ({ method, path }) => (method === 'POST' && path === '/billing/trial' ? { status: 422, body: { success: false, code: 'trial_phone_used', message: 'This mobile number has already had a free trial.' } } : undefined),
    );
    await open('/advocate/settings/subscription', advocate(state));
    await fireEvent.press(await screen.findByTestId('start-trial'));
    expect(await screen.findByTestId('manage-error')).toHaveTextContent('This mobile number has already had a free trial.');
  });
});

// ── Plans ────────────────────────────────────────────────────────────────

describe('plans (read only)', () => {
  it('lists plans with recommended and promo labels and compares them, with nothing to buy', async () => {
    phone();
    const mock = billingApi(() => response(access()));
    await open('/advocate/settings/subscription/plans', advocate(access()));

    const team = within(await screen.findByTestId('plan-team-yearly'));
    expect(team.getByTestId('recommended-team-yearly')).toHaveTextContent('Recommended');
    expect(team.getByTestId('promo-team-yearly')).toHaveTextContent('Launch offer');
    expect(within(screen.getByTestId('plan-starter')).getByTestId('plan-price-starter')).toHaveTextContent('Free');
    expect(within(screen.getByTestId('plan-pro-monthly')).getByText('Your plan')).toBeTruthy();
    expect(screen.getByTestId('plans-app-note')).toHaveTextContent("Plan changes aren't available in the app yet.");
    // Phones: one column.
    expect(StyleSheet.flatten(screen.getByTestId('plan-team-yearly').props.style).flexBasis).toBeUndefined();

    await fireEvent.press(within(screen.getByTestId('plans-view')).getByRole('radio', { name: 'Compare' }));
    const chambers = within(await screen.findByTestId('compare-chambers'));
    expect(chambers.getByLabelText('Team: Included')).toBeTruthy();
    expect(chambers.getByLabelText('Professional: Not included')).toBeTruthy();
    expect(within(screen.getByTestId('compare-active_cases')).getAllByText('Unlimited')).toHaveLength(1);
    expectNoPurchase(mock);
  });

  it('puts the plan cards in two columns on a tablet', async () => {
    tablet();
    billingApi(() => response(access()));
    await open('/advocate/settings/subscription/plans', advocate(access()));
    expect(StyleSheet.flatten((await screen.findByTestId('plan-team-yearly')).props.style).flexBasis).toBe('45%');
  });

  it('says plans are hidden during the free launch', async () => {
    const state = access({ status: 'free_launch', plan: null, free_launch: { paid_mode_starts_at: null } });
    billingApi(() => response(state, null), undefined, plans({ plans: [], plans_visible: false, free_launch: true, trial_days: 0 }));
    await open('/advocate/settings/subscription/plans', advocate(state));
    expect(await screen.findByTestId('plans-free-launch')).toBeTruthy();
    expect(screen.getByText('No plans to show')).toBeTruthy();
  });
});

// ── Usage ────────────────────────────────────────────────────────────────

describe('usage', () => {
  it('shows used, limit and remaining with accessible progress bars, and Unlimited without a bar', async () => {
    const mock = billingApi(() => response(access()));
    await open('/advocate/settings/subscription', advocate(access()));
    await fireEvent.press(await screen.findByTestId('open-usage'));
    expect(await screen.findByTestId('usage-screen')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/settings/subscription/usage');

    const cases = within(await screen.findByTestId('usage-active_cases'));
    expect(cases.getByText('12 of 50')).toBeTruthy();
    expect(cases.getByText('38 left')).toBeTruthy();
    expect(cases.getByRole('progressbar', { name: 'Active cases' }).props.accessibilityValue).toMatchObject({ min: 0, max: 100, now: 24 });

    const clients = within(screen.getByTestId('usage-clients'));
    expect(clients.getByText('30 used')).toBeTruthy();
    expect(clients.getByTestId('usage-unlimited-clients')).toHaveTextContent('Unlimited');
    expect(clients.queryByRole('progressbar')).toBeNull();

    expect(within(screen.getByTestId('usage-storage_mb')).getByText('120 MB of 1,024 MB')).toBeTruthy();
    expect(within(screen.getByTestId('usage-upload_mb')).getByText('Up to 20 MB per file')).toBeTruthy();
    expect(within(screen.getByTestId('usage-ai_daily_requests')).getByRole('progressbar').props.accessibilityValue.now).toBe(100);
    expect(within(screen.getByTestId('usage-ai_monthly_tokens')).getByText('12,500 of 1,00,000')).toBeTruthy();
    expect(screen.getByTestId('usage-group-ai')).toBeTruthy();
    expectNoPurchase(mock);
  });

  it('notes when limits are not applied yet', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/billing/subscription') return ok(response(access({ enforced: false })));
      if (method === 'GET' && path === '/billing/usage') return ok(usage({ enforced: false }));
      return undefined;
    });
    await open('/advocate/settings/subscription/usage', advocate(access({ enforced: false })));
    expect(await screen.findByTestId('usage-not-enforced')).toBeTruthy();
  });
});

// ── History ──────────────────────────────────────────────────────────────

describe('payments, invoices and refunds', () => {
  const history: ApiHandler = ({ method, path }) => {
    if (method !== 'GET') return undefined;
    if (path === '/billing/payments') {
      return ok(
        paged([
          payment(),
          payment({ uuid: 'pay-2', status: 'pending', paid_at: null, invoice: null, coupon: null }),
          payment({ uuid: 'pay-3', status: 'cancelled', paid_at: null, cancelled_at: '2026-12-09T06:30:00+00:00', invoice: null, coupon: null }),
          payment({ uuid: 'pay-4', status: 'refunded', refunded_minor: 80000, refund_status: 'full' }),
          payment({ uuid: 'pay-5', status: 'partially_refunded', refunded_minor: 30000, refund_status: 'partial', invoice: { uuid: 'inv-5', number: 'INV-2026-000005' } }),
        ]),
      );
    }
    if (path === '/billing/payments/pay-5') {
      return ok({ payment: payment({ uuid: 'pay-5', status: 'partially_refunded', refunded_minor: 30000, refund_status: 'partial', credit_minor: 5000, invoice: { uuid: 'inv-5', number: 'INV-2026-000005' } }), access: access() });
    }
    if (path === '/billing/invoices/inv-5') {
      return ok(invoice({ uuid: 'inv-5', number: 'INV-2026-000005', credit_notes: [{ uuid: 'ref-1', number: 'INV-CN-2026-000001', type: 'partial', amount_minor: 30000, currency: 'INR', status: 'succeeded', succeeded_at: '2026-12-11T07:30:00+00:00' }] }));
    }
    if (path === '/billing/invoices') return ok(paged([invoice(), invoice({ uuid: 'inv-9', number: 'INV-2026-000009', title: 'tax_invoice', is_tax_invoice: true })]));
    if (path === '/billing/refunds') return ok(paged([refund(), refund({ uuid: 'ref-2', status: 'pending', credit_note_number: null, succeeded_at: null })]));
    return undefined;
  };

  it('lists payments in every status and opens a payment with its breakdown, invoice and credit note', async () => {
    const mock = billingApi(() => response(access()), history);
    await open('/advocate/settings/subscription/history', advocate(access()));

    const list = within(await screen.findByTestId('payment-list'));
    expect(within(list.getByTestId('payment-row-pay-1')).getByTestId('payment-status')).toHaveTextContent('Paid');
    expect(within(list.getByTestId('payment-row-pay-2')).getByTestId('payment-status')).toHaveTextContent('Pending');
    expect(within(list.getByTestId('payment-row-pay-3')).getByTestId('payment-status')).toHaveTextContent('Cancelled');
    expect(within(list.getByTestId('payment-row-pay-4')).getByTestId('payment-status')).toHaveTextContent('Refunded');
    expect(within(list.getByTestId('payment-row-pay-5')).getByTestId('payment-status')).toHaveTextContent('Partly refunded');
    expect(within(list.getByTestId('payment-row-pay-5')).getByText('Refunded: ₹300.00')).toBeTruthy();
    expectNoPurchase(mock);

    await fireEvent.press(list.getByTestId('payment-row-pay-5'));
    const summary = within(await screen.findByTestId('payment-summary'));
    expect(summary.getByText('Coupon WELCOME10')).toBeTruthy();
    // Plan discount and coupon discount.
    expect(summary.getAllByText('− ₹100.00')).toHaveLength(2);
    expect(summary.getByText('− ₹50.00')).toBeTruthy();
    expect(summary.getByText('Credit from your previous plan')).toBeTruthy();
    expect(summary.getByTestId('payment-total')).toHaveTextContent('₹800.00');
    expect(summary.getByTestId('payment-refunded')).toHaveTextContent('Refunded: ₹300.00');
    expect(await screen.findByTestId('invoice-kind-inv-5')).toHaveTextContent(/Not a GST tax invoice\./);

    await fireEvent.press(await screen.findByTestId('open-credit-note-ref-1'));
    await waitFor(() => expect(openFile).toHaveBeenCalledWith('/billing/refunds/ref-1/credit-note', 'INV-CN-2026-000001.pdf'));
    await fireEvent.press(screen.getByTestId('open-payment-invoice'));
    await waitFor(() => expect(openFile).toHaveBeenCalledWith('/billing/invoices/inv-5/download', 'INV-2026-000005.pdf'));
    expectNoPurchase(mock);
  });

  it('marks receipts that are not tax invoices from the server flag and opens invoices through the protected endpoint', async () => {
    billingApi(() => response(access()), history);
    await open('/advocate/settings/subscription/history?view=invoices', advocate(access()));

    const receipt = within(await screen.findByTestId('invoice-inv-1'));
    expect(receipt.getByText('Invoice / payment receipt')).toBeTruthy();
    expect(receipt.getByText('Not a GST tax invoice.')).toBeTruthy();
    expect(receipt.getByText('Reference pay_TEST123')).toBeTruthy();
    const tax = within(screen.getByTestId('invoice-inv-9'));
    expect(tax.getByText('Tax invoice')).toBeTruthy();
    expect(tax.queryByText('Not a GST tax invoice.')).toBeNull();

    await fireEvent.press(receipt.getByLabelText('Download invoice INV-2026-000001 as PDF'));
    await waitFor(() => expect(openFile).toHaveBeenCalledWith('/billing/invoices/inv-1/download', 'INV-2026-000001.pdf'));
  });

  it('lists refunds and opens a credit note once the refund succeeded', async () => {
    billingApi(() => response(access()), history);
    await open('/advocate/settings/subscription/history?view=refunds', advocate(access()));

    const done = within(await screen.findByTestId('refund-ref-1'));
    expect(done.getByText('Partial refund')).toBeTruthy();
    await fireEvent.press(done.getByTestId('open-credit-note-ref-1'));
    await waitFor(() => expect(openFile).toHaveBeenCalledWith('/billing/refunds/ref-1/credit-note', 'INV-CN-2026-000001.pdf'));
    expect(within(screen.getByTestId('refund-ref-2')).getByText('The credit note is available once the refund is complete.')).toBeTruthy();
    expect(screen.queryByTestId('open-credit-note-ref-2')).toBeNull();
  });
});

// ── Banner ───────────────────────────────────────────────────────────────

describe('subscription banner (Phase 17 states)', () => {
  it('decides the new banner kinds', () => {
    // Same rules as the website: only near the date (`renewal_due`).
    expect(bannerKind(access({ cancel_at_period_end: true }))).toBeNull();
    expect(bannerKind(access({ cancel_at_period_end: true, renewal_due: true }))).toBe('cancelling');
    expect(bannerKind(access({ status: 'suspended', mode: 'read_only' }))).toBe('suspended');
    expect(bannerKind(access({ status: 'free_launch', renewal_due: true, free_launch: { paid_mode_starts_at: '2027-02-01T00:00:00+00:00' } }))).toBe('free_launch_ending');
    expect(bannerKind(access({ status: 'free_launch', free_launch: { paid_mode_starts_at: '2027-02-01T00:00:00+00:00' } }))).toBeNull();
    // No notice while the free launch has no end date, and nothing for complimentary access.
    expect(bannerKind(access({ status: 'free_launch', free_launch: { paid_mode_starts_at: null } }))).toBeNull();
    expect(bannerKind(access({ status: 'complimentary', cancel_at_period_end: true }))).toBeNull();
    expect(bannerKind(access({ status: 'cancelled', mode: 'read_only' }))).toBe('read_only');
  });

  it.each<[string, () => SubscriptionAccess, string, string]>([
    ['cancelling', () => access({ cancel_at_period_end: true, renewal_due: true }), 'Renewal cancelled', 'Renewal is cancelled. You keep access until 10 Mar 2027. You can undo this before then.'],
    [
      'suspended',
      () => access({ status: 'suspended', mode: 'read_only' }),
      'Subscription suspended',
      'Your subscription is suspended by the platform team. You can view and export your data; nothing is deleted. Contact support if you have questions.',
    ],
    [
      'free_launch_ending',
      () => access({ status: 'free_launch', plan: null, renewal_due: true, free_launch: { paid_mode_starts_at: '2027-02-01T00:00:00+00:00' } }),
      'Free launch ending',
      'Free launch access ends on 1 Feb 2027. Nothing is charged automatically.',
    ],
  ])('shows %s calmly and only links to the subscription screen', async (kind, state, title, text) => {
    const mock = billingApi(() => response(state()));
    await open('/advocate', advocate(state()));
    const banner = within(await screen.findByTestId(`subscription-banner-${kind}`));
    expect(banner.getByText(title)).toBeTruthy();
    expect(banner.getByText(text)).toBeTruthy();
    expect(banner.getByTestId('subscription-banner-action')).toHaveTextContent('View subscription');
    expectNoPurchase(mock);
    await fireEvent.press(banner.getByTestId('subscription-banner-action'));
    expect(await screen.findByTestId('subscription-screen')).toBeTruthy();
  });
});

// ── Hindi and tablet ─────────────────────────────────────────────────────

describe('Hindi and layout', () => {
  it('shows the status, actions and usage words in Hindi', async () => {
    await act(() => i18n.changeLanguage('hi'));
    const grace = access({ status: 'grace', ends_at: '2026-12-09T06:30:00+00:00', grace_ends_at: '2026-12-12T06:30:00+00:00' });
    billingApi(() => response(grace));
    await open('/advocate/settings/subscription', advocate(grace, { locale: 'hi' }));

    expect(within(await screen.findByTestId('subscription-status')).getByTestId('access-badge')).toHaveTextContent('रियायत अवधि');
    expect(screen.getByText('पूरी पहुँच')).toBeTruthy();
    expect(screen.getByTestId('subscription-status-text')).toHaveTextContent(/पूरी पहुँच बनी रहेगी/);
    expect(screen.getByText('सदस्यता प्रबंधन')).toBeTruthy();
    expect(screen.getByTestId('plan-changes-note')).toHaveTextContent('प्लान बदलना अभी ऐप में उपलब्ध नहीं है।');
    expect(screen.getByText('पूरी पहुँच इस तिथि तक')).toBeTruthy();
  });

  it('puts status and features side by side on a tablet', async () => {
    tablet();
    billingApi(() => response(access()));
    await open('/advocate/settings/subscription', advocate(access()));
    expect(await screen.findByTestId('subscription-features')).toBeTruthy();
    const columns = within(screen.getByTestId('subscription-columns'));
    expect(columns.getByTestId('subscription-status')).toBeTruthy();
    expect(columns.getByTestId('subscription-features')).toBeTruthy();
  });

  it('uses one column on a phone', async () => {
    phone();
    billingApi(() => response(access()));
    await open('/advocate/settings/subscription', advocate(access()));
    expect(await screen.findByTestId('subscription-features')).toBeTruthy();
    expect(screen.queryByTestId('subscription-columns')).toBeNull();
  });
});
