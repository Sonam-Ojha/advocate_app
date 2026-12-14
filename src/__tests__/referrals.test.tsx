/**
 * "Invite and earn" (Phase 17 platform referrals, docs/REFERRAL_AND_REWARDS.md) for advocates (`/billing/referral…`) and
 * clients (`/my/referral…`): code, share and copy, invite history with masked names, rewards with expiry and coupon code,
 * the program-off state, the More row, Hindi and the tablet layout. Not the Phase 13 case referral.
 */
import * as Clipboard from 'expo-clipboard';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Share } from 'react-native';

import AdvocateInvite from '@/app/advocate/settings/invite';
import ClientInvite from '@/app/client/settings/invite';
import { env } from '@/config/env';
import type { AuthUser } from '@/features/auth/types';
import { referralRoutes } from '@/features/invite/routes';
import type { MyReferral, MyReferralSummary, ReferralRewardItem } from '@/features/invite/types';
import { AccountLinks, accountLinks } from '@/features/shell/AccountLinks';
import i18n from '@/lib/i18n';
import * as deviceLayout from '@/navigation/deviceLayout';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, mockApiHandler, requestsTo, rootLayoutFor, type ApiHandler } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const paged = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 10, total: items.length, last_page: 1 } });
const setString = Clipboard.setStringAsync as jest.Mock;

function summary(overrides: Partial<MyReferralSummary> = {}): MyReferralSummary {
  return {
    enabled: true,
    code: 'ABCD2345',
    link: 'https://app.example.test/register?ref=ABCD2345',
    rewards: { referrer: { type: 'extra_days', value: 30 }, referee: { type: 'extra_ai', value: 50 } },
    qualification: { rule: 'verified_phone_and_cases', min_cases: 2 },
    ends_at: '2027-03-31T00:00:00+00:00',
    counts: { invited: 3, qualified: 1, rewards_granted: 1 },
    ...overrides,
  };
}

const referrals = (): MyReferral[] => [
  { uuid: 'r-1', referee: 'Asha K.', status: 'rewarded', registered_at: '2026-12-01T06:30:00+00:00', qualified_at: '2026-12-03T06:30:00+00:00', rewarded_at: '2026-12-03T06:30:00+00:00' },
  { uuid: 'r-2', referee: 'Ravi', status: 'registered', registered_at: '2026-12-05T06:30:00+00:00', qualified_at: null, rewarded_at: null },
];

function reward(overrides: Partial<ReferralRewardItem> = {}): ReferralRewardItem {
  return {
    uuid: 'w-1',
    referral: 'r-1',
    beneficiary: 'referrer',
    type: 'discount_coupon',
    value: 10,
    feature_key: null,
    discount_type: 'percent',
    status: 'granted',
    pending_reason: null,
    expires_at: '2027-01-31T00:00:00+00:00',
    granted_at: '2026-12-03T06:30:00+00:00',
    revoked_at: null,
    coupon_code: 'REF-7XQ2',
    ...overrides,
  };
}

const rewards = (): ReferralRewardItem[] => [
  reward(),
  reward({ uuid: 'w-2', type: 'extra_days', value: 30, discount_type: null, status: 'pending', pending_reason: 'no_subscription', coupon_code: null, granted_at: null }),
  reward({ uuid: 'w-3', type: 'feature_access', value: 7, feature_key: 'court_tracker', discount_type: null, status: 'expired', coupon_code: null, expires_at: '2026-12-10T00:00:00+00:00' }),
];

/** One portal's referral endpoints; `extra` wins. */
function referralApi(base: '/billing/referral' | '/my/referral', data: MyReferralSummary = summary(), extra: ApiHandler = () => undefined): jest.Mock {
  return mockApiHandler((request) => {
    const own = extra(request);
    if (own) return own;
    if (request.method !== 'GET') return undefined;
    if (request.path === base) return ok(data);
    if (request.path === `${base}/referrals`) return ok(paged(referrals()));
    if (request.path === `${base}/rewards`) return ok(paged(rewards()));
    return undefined;
  });
}

function AdvocateMore() {
  return <AccountLinks role="advocate" />;
}
function ClientMore() {
  return <AccountLinks role="client" />;
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': AdvocateMore,
    'advocate/settings/invite': AdvocateInvite,
    'client/settings/_layout': SectionStack,
    'client/settings/index': ClientMore,
    'client/settings/invite': ClientInvite,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { permissions: ['portal.advocate.access'], ...overrides });
const client = () => makeUser(['client'], { permissions: ['portal.client.access'] });
const open = (url: string, user: AuthUser) => renderRouter(routes(user), { initialUrl: url });

beforeEach(() => setString.mockClear());
afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
});

describe('More links', () => {
  it('lists Invite and earn for advocates and clients, with links from referralRoutes', () => {
    const t = i18n.t.bind(i18n) as unknown as (key: string) => string;
    const advocateLinks = accountLinks('advocate', t);
    const clientLinks = accountLinks('client', t);
    expect(advocateLinks.find((link) => link.key === 'invite')?.href).toBe('/advocate/settings/invite');
    expect(clientLinks.find((link) => link.key === 'invite')?.href).toBe('/client/settings/invite');
    expect(referralRoutes('client').view('rewards')).toBe('/client/settings/invite?view=rewards');
  });

  it('opens the client screen from More and reads the client endpoints', async () => {
    const mock = referralApi('/my/referral');
    await open('/client/settings', client());
    await fireEvent.press(await screen.findByTestId('account-link-invite'));
    expect(await screen.findByTestId('invite-screen')).toBeTruthy();
    expect(screen).toHavePathname('/client/settings/invite');
    expect(await screen.findByTestId('invite-code')).toHaveTextContent('ABCD2345');
    expect(requestsTo(mock, 'GET', '/my/referral').length).toBeGreaterThan(0);
    expect(requestsTo(mock, 'GET', '/billing/referral')).toHaveLength(0);
  });
});

describe('invite and earn (advocate)', () => {
  it('shows the code and link, how it works and the counts', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(390, 844));
    const mock = referralApi('/billing/referral');
    await open('/advocate/settings/invite', advocate());

    expect(await screen.findByTestId('invite-code')).toHaveTextContent('ABCD2345');
    expect(screen.getByTestId('invite-link')).toHaveTextContent('https://app.example.test/register?ref=ABCD2345');
    expect(screen.getByTestId('invite-you-get')).toHaveTextContent('30 extra subscription days');
    expect(screen.getByTestId('invite-they-get')).toHaveTextContent('50 extra AI requests');
    const how = within(screen.getByTestId('invite-how'));
    expect(how.getByText('An invite counts when the person verifies their mobile number; an advocate also needs to add 2 cases.')).toBeTruthy();
    expect(how.getByText('The program ends on 31 Mar 2027.')).toBeTruthy();
    expect(within(screen.getByTestId('invite-count-invited')).getByText('3')).toBeTruthy();
    expect(screen.getByText('Rewards are never cash. There is no wallet, balance or withdrawal.')).toBeTruthy();
    expect(screen.queryByTestId('invite-columns')).toBeNull();
    expect(requestsTo(mock, 'GET', '/billing/referral').length).toBeGreaterThan(0);
  });

  it('shares the server link through the share sheet and copies the code and the link', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    referralApi('/billing/referral');
    await open('/advocate/settings/invite', advocate());

    await fireEvent.press(await screen.findByTestId('invite-share-button'));
    expect(share).toHaveBeenCalledWith({ message: `Join me on ${env.appName}. Register with my invite link: https://app.example.test/register?ref=ABCD2345 (invite code ABCD2345).` });

    await fireEvent.press(screen.getByTestId('invite-copy-code'));
    await waitFor(() => expect(setString).toHaveBeenCalledWith('ABCD2345'));
    expect(await screen.findByText('Code copied')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('invite-copy-link'));
    await waitFor(() => expect(setString).toHaveBeenCalledWith('https://app.example.test/register?ref=ABCD2345'));
  });

  it('lists invites with masked names and rewards with expiry, pending reason and coupon code', async () => {
    referralApi('/billing/referral');
    await open('/advocate/settings/invite', advocate());

    const history = within(await screen.findByTestId('invite-history'));
    expect(history.getByText('Names are shortened to protect privacy.')).toBeTruthy();
    expect(within(history.getByTestId('invite-r-1')).getByText('Asha K.')).toBeTruthy();
    expect(within(history.getByTestId('invite-r-1')).getByText('Rewarded')).toBeTruthy();
    expect(within(history.getByTestId('invite-r-2')).getByText('Joined on 5 Dec 2026')).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId('invite-view')).getByRole('radio', { name: 'Your rewards' }));
    const coupon = within(await screen.findByTestId('reward-w-1'));
    expect(coupon.getByText('10% off a subscription')).toBeTruthy();
    expect(coupon.getByText('Granted')).toBeTruthy();
    expect(coupon.getByTestId('reward-expiry-w-1')).toHaveTextContent('Valid until 31 Jan 2027');
    expect(coupon.getByText('REF-7XQ2')).toBeTruthy();
    await fireEvent.press(coupon.getByTestId('copy-coupon-w-1'));
    await waitFor(() => expect(setString).toHaveBeenCalledWith('REF-7XQ2'));
    // D9: the app never points to a checkout or an outside payment page.
    expect(screen.queryByText(/checkout|website|\bpay\b/i)).toBeNull();

    const pending = within(screen.getByTestId('reward-w-2'));
    expect(pending.getByText('30 extra subscription days')).toBeTruthy();
    expect(pending.getByText('Waiting: this reward is added when you have a subscription.')).toBeTruthy();
    const expired = within(screen.getByTestId('reward-w-3'));
    expect(expired.getByText('7 days of Court tracker')).toBeTruthy();
    expect(expired.getByText('Expired on 10 Dec 2026')).toBeTruthy();
  });

  it('says when the program is off and keeps earlier rewards listed', async () => {
    referralApi('/billing/referral', summary({ enabled: false, code: null, link: null, rewards: null, qualification: null, ends_at: null, counts: { invited: 1, qualified: 1, rewards_granted: 1 } }));
    await open('/advocate/settings/invite?view=rewards', advocate());

    expect(await screen.findByTestId('invite-closed')).toBeTruthy();
    expect(screen.getByText('The referral program is not available right now')).toBeTruthy();
    expect(screen.queryByTestId('invite-share')).toBeNull();
    expect(screen.queryByTestId('invite-code')).toBeNull();
    expect(await screen.findByTestId('reward-w-1')).toBeTruthy();
  });

  it('puts the share card and how it works side by side on a tablet', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(1024, 768));
    referralApi('/billing/referral');
    await open('/advocate/settings/invite', advocate());
    const columns = within(await screen.findByTestId('invite-columns'));
    expect(columns.getByTestId('invite-share')).toBeTruthy();
    expect(columns.getByTestId('invite-how')).toBeTruthy();
  });

  it('shows the screen in Hindi', async () => {
    await act(() => i18n.changeLanguage('hi'));
    referralApi('/billing/referral');
    await open('/advocate/settings/invite', advocate({ locale: 'hi' }));

    expect(await screen.findByTestId('invite-code')).toHaveTextContent('ABCD2345');
    expect(screen.getByText('आपका आमंत्रण कोड')).toBeTruthy();
    expect(screen.getByTestId('invite-you-get')).toHaveTextContent('30 अतिरिक्त सदस्यता दिन');
    expect(screen.getByText('कार्यक्रम 31 मार्च 2027 को समाप्त होगा।')).toBeTruthy();
    expect(screen.getByText('पुरस्कार कभी नकद नहीं होते। कोई वॉलेट, शेष राशि या निकासी नहीं है।')).toBeTruthy();
  });
});
