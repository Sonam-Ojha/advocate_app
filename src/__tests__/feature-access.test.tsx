import { renderRouter, screen, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateMore from '@/app/advocate/settings/index';
import { aiRequestError } from '@/features/ai/format';
import { UsageMeter } from '@/features/ai/components';
import type { AiStatus } from '@/features/ai/types';
import { featureEnabled, featureFlags, featureState } from '@/features/auth/featureAccess';
import type { AuthUser } from '@/features/auth/types';
import { NotificationPreferencesSection } from '@/features/notifications/NotificationSettings';
import { notificationHref } from '@/features/notifications/push';
import { ApiError } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import * as deviceLayout from '@/navigation/deviceLayout';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, mockApiHandler, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const stub = (label: string) =>
  function Stub() {
    return <Text>{label}</Text>;
  };

const advocate = (features?: AuthUser['features']) =>
  makeUser(['advocate'], { permissions: ['portal.advocate.access', 'ai.assistant.use'], ...(features ? { features } : {}) });

function routes(user: AuthUser, extra: Record<string, unknown> = {}) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': stub('home-stub'),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': AdvocateMore,
    ...extra,
  };
}

beforeEach(() => {
  jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(375, 667));
});
afterEach(() => jest.restoreAllMocks());

describe('feature availability from auth/me (Phase 16)', () => {
  it('reads the server state; a missing key counts as enabled', () => {
    const user = advocate({ ai_assistant: { enabled: false, reason: 'verification_required' }, community: { enabled: true, reason: null } });
    expect(featureState(user, 'ai_assistant')).toEqual({ enabled: false, reason: 'verification_required' });
    expect(featureEnabled(user, 'community')).toBe(true);
    expect(featureEnabled(user, 'network')).toBe(true);
    expect(featureEnabled(makeUser(['advocate']), 'ai_assistant')).toBe(true);
    expect(featureFlags(user)).toEqual({ ai_assistant: false, community: true });
  });

  it('shows the AI button while the assistant is enabled', async () => {
    mockApiHandler(() => undefined);
    await renderRouter(routes(advocate({ ai_assistant: { enabled: true, reason: null } })), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    expect(screen.getByTestId('fab-ai')).toBeTruthy();
  });

  it('hides the AI button when the assistant is switched off for the advocate', async () => {
    mockApiHandler(() => undefined);
    await renderRouter(routes(advocate({ ai_assistant: { enabled: false, reason: 'disabled' } })), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    expect(screen.queryByTestId('fab-ai')).toBeNull();
  });

  it('explains an unavailable feature in More and hides community links', async () => {
    mockApiHandler(() => undefined);
    const user = advocate({
      ai_assistant: { enabled: false, reason: 'verification_required' },
      network: { enabled: false, reason: 'restricted' },
      community: { enabled: false, reason: 'disabled' },
    });
    await renderRouter(routes(user), { initialUrl: '/advocate/settings' });
    const ai = await screen.findByTestId('legal-ai-section');
    expect(within(ai).queryByTestId('open-legal-ai')).toBeNull();
    expect(within(ai).getByText('This feature is available after your enrolment is verified.')).toBeTruthy();
    expect(within(ai).getByTestId('legal-ai-unavailable-verify')).toBeTruthy();
    const network = screen.getByTestId('network-section');
    expect(within(network).getByText(/not available for your account/)).toBeTruthy();
    expect(within(network).queryByTestId('legal-ai-unavailable-verify')).toBeNull();
    expect(screen.queryByTestId('more-community')).toBeNull();
    expect(screen.getByTestId('more-groups')).toBeTruthy();
    // Phase 16 rows of More.
    const links = screen.getByTestId('account-links');
    for (const key of ['announcements', 'support', 'feedback', 'verification', 'appeals', 'delete-account']) expect(within(links).getByTestId(`account-link-${key}`)).toBeTruthy();
    expect(screen.getByTestId('open-verification')).toBeTruthy();
  });
});

describe('other Phase 16 additions', () => {
  it('translates ai_busy', () => {
    const t = i18n.t.bind(i18n);
    expect(aiRequestError(new ApiError('Server wording', 429, 'ai_busy'), t, 'en')).toBe('The assistant is busy with your previous question. Wait a moment and try again.');
  });

  it('labels the account_updates notification category', async () => {
    mockApiHandler(({ method, path }) =>
      method === 'GET' && path === '/account/notification-preferences'
        ? ok({ categories: [{ key: 'account_updates', channels: [{ channel: 'in_app', enabled: true, available: true, locked: true }] }] })
        : undefined,
    );
    await renderRouter({ _layout: rootLayoutFor(advocate()), index: NotificationPreferencesSection }, { initialUrl: '/' });
    expect(await screen.findByText('Account and support')).toBeTruthy();
  });

  it('shows what is left of the AI limits and any extra the platform team granted', async () => {
    const window = { requests: 8, request_limit: 25, tokens: 0, token_limit: null, remaining_requests: 17, remaining_tokens: null, extra_requests: 5, extra_tokens: 0, resets_at: null };
    const status = { usage: { daily: window, monthly: { ...window, extra_requests: 0, remaining_requests: null, request_limit: null } } } as unknown as AiStatus;
    mockApiHandler(() => undefined);
    await renderRouter({ _layout: rootLayoutFor(advocate()), index: () => <UsageMeter status={status} /> }, { initialUrl: '/' });
    const daily = await screen.findByTestId('ai-usage-daily');
    expect(within(daily).getByText('17 requests left')).toBeTruthy();
    expect(within(daily).getByText('Includes 5 extra requests from the platform team')).toBeTruthy();
    expect(within(screen.getByTestId('ai-usage-monthly')).queryByText(/left/)).toBeNull();
  });

  it('maps the new notification links and keeps console-only links out of the app', () => {
    expect(notificationHref({ type: 'legal_library' }, 'advocate')).toBeNull();
    expect(notificationHref({ type: 'admin_support_ticket', ticket: 't-1' }, 'advocate')).toBeNull();
    expect(notificationHref({ type: 'announcement', announcement: 'a-1' }, 'advocate')).toBe('/advocate/settings/announcements');
    expect(notificationHref({ type: 'deletion_request', request: 'd-1' }, 'client')).toBe('/client/settings/delete-account');
    expect(notificationHref({ type: 'appeal', appeal: 'p-1' }, 'advocate')).toBe('/advocate/settings/appeals');
  });
});

