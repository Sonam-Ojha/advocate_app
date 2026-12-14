import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateHome from '@/app/advocate/index';
import AdvocateHelp from '@/app/advocate/settings/help';
import type { AdvocateDashboardData, Widget } from '@/features/dashboard/types';
import { introSeenKey } from '@/features/onboarding/IntroSlides';
import type { OnboardingState, Preferences } from '@/features/preferences/types';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, mockApi, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const ready = <T,>(data: T): Widget<T> => ({ status: 'ready', module: null, data });
const user = makeUser(['advocate'], { uuid: 'user-7', permissions: ['ai.assistant.use'] });

function dashboard(): AdvocateDashboardData {
  return {
    user: { name: 'Asha Verma' },
    practice: null,
    verification_status: 'unverified',
    widgets: {
      cases: ready({ total: 0, active: 0, pending: 0, closed: 0, recent: [] }),
      hearings: ready({ today: 0, this_week: 0, overdue: 0, items: [] }),
      tasks: ready({ open: 0, due_today: 0, overdue: 0, urgent: 0, items: [] }),
      clients: ready({ total: 0, with_portal: 0, recent: [] }),
      documents: ready({ total: 0, this_week: 0, shared: 0, recent: [] }),
      fees: { status: 'unavailable', module: 'billing', data: null },
      court_tracker: { status: 'unavailable', module: 'court_tracker', data: null },
      legal_ai: { status: 'unavailable', module: 'legal_ai', data: null },
      notifications: { status: 'ready', module: null, data: { unread_count: 0, items: [] } },
      account_setup: { status: 'ready', module: null, data: { completed: 0, total: 0, items: [] } },
    },
    quick_actions: [],
    generated_at: '2026-12-11T09:00:00+00:00',
  } as unknown as AdvocateDashboardData;
}

function onboarding(overrides: Partial<OnboardingState> = {}): OnboardingState {
  return {
    role: 'advocate',
    steps: [
      { key: 'welcome', kind: 'seen', done: true },
      { key: 'first_case', kind: 'action', done: false },
      { key: 'ai_intro', kind: 'seen', done: false },
    ],
    progress: { done: 1, total: 3 },
    dismissed_at: null,
    completed_at: null,
    seen_tips: [],
    ...overrides,
  };
}

function prefs(state: OnboardingState): Preferences {
  return {
    theme: 'system',
    font_size: 'default',
    dashboard: { widgets: [{ key: 'active_cases', visible: true, available: true, module: null, reason: null }], is_default: true },
    quick_actions: { selected: [], catalogue: [], is_default: true },
    onboarding: state,
  };
}

function routes() {
  return {
    _layout: rootLayoutFor(user),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': AdvocateHome,
    'advocate/cases/_layout': SectionStack,
    'advocate/cases/index': () => <Text>cases-stub</Text>,
    'advocate/cases/new': () => <Text>new-case-stub</Text>,
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': () => <Text>settings-stub</Text>,
    'advocate/settings/help': AdvocateHelp,
    'advocate/settings/ai/index': () => <Text>ai-stub</Text>,
  };
}

function patches(api: jest.Mock): unknown[] {
  return api.mock.calls
    .filter(([url, init]) => String(url).endsWith('/account/onboarding') && (init as RequestInit | undefined)?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('first-run introduction', () => {
  it('shows slides once, with skip, and saves that they were seen', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding())),
      'PATCH /account/onboarding': ok(prefs(onboarding({ seen_tips: ['intro'] }))),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    expect(await screen.findByTestId('onboarding-intro')).toBeTruthy();
    expect(screen.getByTestId('intro-title')).toHaveTextContent(/Welcome to/);

    await fireEvent.press(screen.getByTestId('intro-next'));
    expect(screen.getByTestId('intro-title')).toHaveTextContent('Never miss a date');
    await fireEvent.press(screen.getByTestId('intro-back'));
    expect(screen.getByTestId('intro-title')).toHaveTextContent(/Welcome to/);

    await fireEvent.press(screen.getByTestId('intro-skip'));
    expect(screen.queryByTestId('onboarding-intro')).toBeNull();
    await waitFor(() => expect(patches(api)).toEqual([{ action: 'seen', tip: 'intro' }]));
    expect(await AsyncStorage.getItem(introSeenKey('user-7'))).toBe('1');
  });

  it('ends with "Get started" on the last slide', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding())),
      'PATCH /account/onboarding': ok(prefs(onboarding({ seen_tips: ['intro'] }))),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await screen.findByTestId('onboarding-intro');
    for (let i = 0; i < 3; i += 1) await fireEvent.press(screen.getByTestId('intro-next'));
    expect(screen.queryByTestId('intro-skip')).toBeNull();
    await fireEvent.press(screen.getByTestId('intro-start'));
    expect(screen.queryByTestId('onboarding-intro')).toBeNull();
  });

  it('is not shown again once seen', async () => {
    mockApi({ 'GET /dashboard/advocate': ok(dashboard()), 'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro'] }))) });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await screen.findByTestId('onboarding-checklist');
    expect(screen.queryByTestId('onboarding-intro')).toBeNull();
  });
});

describe('getting-started checklist', () => {
  it('shows progress and opens the real screen of an action step', async () => {
    const api = mockApi({ 'GET /dashboard/advocate': ok(dashboard()), 'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro'] }))) });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    const list = await screen.findByTestId('onboarding-checklist');
    expect(within(list).getByText('1 of 3 done')).toBeTruthy();
    expect(screen.getByTestId('onboarding-progress').props.accessibilityValue).toMatchObject({ now: 1, max: 3 });

    await fireEvent.press(screen.getByTestId('onboarding-step-first_case'));
    expect(screen).toHavePathname('/advocate/cases/new');
    // An action step is finished by the action itself, never marked by the app.
    expect(patches(api)).toEqual([]);
  });

  it('marks a "seen" step when it is opened', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro'] }))),
      'PATCH /account/onboarding': ok(prefs(onboarding({ seen_tips: ['intro', 'ai_intro'] }))),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await fireEvent.press(await screen.findByTestId('onboarding-step-ai_intro'));
    await waitFor(() => expect(patches(api)).toEqual([{ action: 'seen', tip: 'ai_intro' }]));
    expect(screen).toHavePathname('/advocate/settings/ai');
  });

  it('can be hidden', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro'] }))),
      'PATCH /account/onboarding': ok(prefs(onboarding({ seen_tips: ['intro'], dismissed_at: '2026-12-11T10:00:00+00:00' }))),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    await fireEvent.press(await screen.findByTestId('onboarding-dismiss'));
    await waitFor(() => expect(screen.queryByTestId('onboarding-checklist')).toBeNull());
    expect(patches(api)).toEqual([{ action: 'dismiss' }]);
  });
});

describe('coach-mark tips', () => {
  it('shows one tip at a time and moves on after "Got it"', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro'] }))),
      'PATCH /account/onboarding': ok(prefs(onboarding({ seen_tips: ['intro', 'customize'] }))),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    expect(await screen.findByTestId('coach-customize')).toBeTruthy();
    expect(screen.queryByTestId('coach-search')).toBeNull();
    await fireEvent.press(screen.getByTestId('coach-got-it'));
    await waitFor(() => expect(screen.getByTestId('coach-search')).toBeTruthy());
    expect(patches(api)).toEqual([{ action: 'seen', tip: 'customize' }]);
  });

  it('points at the AI button only for advocates who may use it', async () => {
    mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro', 'customize', 'search'] }))),
    });
    await renderRouter(routes(), { initialUrl: '/advocate' });
    expect(await screen.findByTestId('coach-ai_button')).toBeTruthy();
  });
});

describe('help & support', () => {
  it('replays the introduction from settings', async () => {
    const api = mockApi({
      'GET /dashboard/advocate': ok(dashboard()),
      'GET /account/preferences': ok(prefs(onboarding({ seen_tips: ['intro'], completed_at: '2026-12-10T10:00:00+00:00' }))),
      'PATCH /account/onboarding': ok(prefs(onboarding({ seen_tips: [] }))),
      '/system/config': ok({}),
    });
    await AsyncStorage.setItem(introSeenKey('user-7'), '1');
    await renderRouter(routes(), { initialUrl: '/advocate/settings/help' });
    expect(await screen.findByTestId('help-topics')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('help-topic-legal_ai'));
    expect(screen.getByTestId('help-topic-legal_ai-body')).toHaveTextContent(/verified only when/);
    expect(screen.getByTestId('help-guidelines')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('help-replay'));
    await waitFor(() => expect(patches(api)).toEqual([{ action: 'replay' }]));
    expect(await screen.findByTestId('onboarding-intro')).toBeTruthy();
    expect(screen).toHavePathname('/advocate');
  });
});
