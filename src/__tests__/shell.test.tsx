import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { render, screen as rntlScreen } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { act } from 'react';
import { StyleSheet, Text as NativeText } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateChatLayout from '@/app/advocate/chat/_layout';
import AdvocateChatHome from '@/app/advocate/chat/index';
import SettingsLayout from '@/app/advocate/settings/_layout';
import AdvocateDisplay from '@/app/advocate/settings/display';
import AdvocateNotifications from '@/app/advocate/notifications';
import AdvocateNotificationsLayout from '@/app/advocate/notifications/_layout';
import { Text } from '@/components/Text';
import { bottomBarHeight, FAB_GAP, FAB_MARGIN, FAB_SIZE, fabLayout, framesOverlap } from '@/features/shell/fab';
import { moreItems, moreSections } from '@/features/shell/MoreMenu';
import { setAuthToken } from '@/lib/api/client';
import { saveSession } from '@/lib/auth/tokenStorage';
import { FONT_SCALES, FONT_SIZE_STORAGE_KEY, getFontSize, restoreSavedFontSize, setFontSize } from '@/lib/fontScale';
import * as deviceLayout from '@/navigation/deviceLayout';
import { advocateNavigation, clientNavigation, visibleTabs } from '@/navigation/roleNavigation';
import { AppProviders } from '@/providers/AppProviders';
import { makeUser, mockApi, rootLayoutFor, testQueryClient } from '@/test/utils';
import { tokens } from '@/theme/tokens';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const stub = (label: string) =>
  function Stub() {
    return <NativeText>{label}</NativeText>;
  };

afterEach(() => {
  act(() => setFontSize('default'));
  setAuthToken(null);
  jest.restoreAllMocks();
});

// ── Tabs ─────────────────────────────────────────────────────────────────

describe('tab sets (Phase 14, D7)', () => {
  it('gives each role its five tabs and no admin area', () => {
    expect(visibleTabs(advocateNavigation).map((tab) => tab.name)).toEqual(['index', 'cases', 'clients', 'chat', 'settings']);
    expect(visibleTabs(clientNavigation).map((tab) => tab.name)).toEqual(['index', 'cases', 'chat', 'settings']);
    // Hearings and Documents remain routes of the area, without a tab button.
    // Notifications belong to no tab (2026-12-22): a hidden tab, so nothing in the bar is highlighted.
    expect(advocateNavigation.tabs.filter((tab) => tab.hidden).map((tab) => tab.name)).toEqual(['hearings', 'documents', 'ai', 'notifications', 'profile']);
    expect(clientNavigation.tabs.filter((tab) => tab.hidden).map((tab) => tab.name)).toEqual(['documents', 'notifications', 'profile']);
    for (const nav of [advocateNavigation, clientNavigation]) {
      expect(nav.tabs.find((tab) => tab.name === 'settings')).toMatchObject({ labelKey: 'nav.more', stack: true });
      expect(nav.tabs.some((tab) => /admin|moderation/i.test(tab.name))).toBe(false);
    }
    // No Super Admin or moderation screens exist in the app.
    expect(existsSync(join(__dirname, '../app/admin'))).toBe(false);
    expect(existsSync(join(__dirname, '../app/advocate/moderation'))).toBe(false);
  });
});

// ── More ─────────────────────────────────────────────────────────────────

describe('More tab', () => {
  it('keeps the settings routes under the same paths (notifications have their own tab)', () => {
    const settings = join(__dirname, '../app/advocate/settings');
    for (const route of ['index.tsx', '_layout.tsx', 'chambers', 'subscription', 'display.tsx']) {
      expect(existsSync(join(settings, route))).toBe(true);
    }
    expect(readFileSync(join(settings, '_layout.tsx'), 'utf8')).toContain('SectionStack');
    const client = join(__dirname, '../app/client/settings');
    for (const route of ['index.tsx', '_layout.tsx', 'display.tsx']) {
      expect(existsSync(join(client, route))).toBe(true);
    }
    // Notifications moved out of More into their own hidden tab (2026-12-22).
    for (const role of ['advocate', 'client']) {
      expect(existsSync(join(__dirname, `../app/${role}/settings/notifications.tsx`))).toBe(false);
      expect(existsSync(join(__dirname, `../app/${role}/notifications/index.tsx`))).toBe(true);
      // The profile too, opened from the side menu (2026-12-23).
      expect(existsSync(join(__dirname, `../app/${role}/settings/profile.tsx`))).toBe(false);
      expect(existsSync(join(__dirname, `../app/${role}/profile/index.tsx`))).toBe(true);
    }
  });

  it('groups the More menu into categories', () => {
    const t = (key: string) => key;
    const advocate = moreSections('advocate', {}, t, ['ai.assistant.use']);
    // Daily work first, no one-row sections (2026-12-22). Groups and Community live only in the Chat tabs.
    expect(advocate.map((section) => [section.key, section.items.map((item) => item.key)])).toEqual([
      ['work', ['hearings', 'documents', 'chambers']],
      ['account', ['verification', 'subscription', 'sign-in', 'security']],
      ['settings', ['notification-settings', 'display']],
      ['help', ['support', 'delete-account']],
    ]);
    expect(moreItems('advocate', {}, t).map((item) => item.href)).toEqual([
      '/advocate/hearings',
      '/advocate/documents',
      '/advocate/settings/chambers',
      '/advocate/settings/verification',
      '/advocate/settings/subscription',
      '/advocate/settings/sign-in',
      '/advocate/settings/security',
      '/advocate/settings/notification-settings',
      '/advocate/settings/display',
      '/advocate/settings/support',
      '/advocate/settings/delete-account',
    ]);
    expect(moreSections('client', {}, t).map((section) => [section.key, section.items.map((item) => item.key)])).toEqual([
      ['work', ['documents']],
      ['account', ['invitation', 'sign-in', 'security']],
      ['settings', ['notification-settings', 'display']],
      ['help', ['support', 'delete-account']],
    ]);
    // Switched-off features disappear from the menu; the Legal AI assistant needs its permission.
    const keys = moreItems('advocate', { messaging: false }, t).map((item) => item.key);
    expect(keys).not.toContain('network');
    expect(keys).not.toContain('legal-ai');
  });

  it('opens the display and notifications screens inside the More stack', async () => {
    mockApi({
      'GET /account/notifications': {
        body: {
          success: true,
          data: [
            { id: 'n1', kind: 'hearing_reminder', title: 'Hearing tomorrow', body: 'Item 14, court room 3', read: false, created_at: '2026-12-11T09:00:00+00:00' },
            { id: 'n2', kind: 'chat', title: 'New message', body: '', read: true, created_at: '2026-12-10T09:00:00+00:00' },
          ],
          meta: { unread_count: 1 },
        },
      },
      'POST /account/notifications/read-all': ok(null),
    });
    await renderRouter(
      {
        _layout: rootLayoutFor(makeUser(['advocate'])),
        'advocate/_layout': AdvocateLayout,
        'advocate/index': stub('home-stub'),
        'advocate/settings/_layout': SettingsLayout,
        'advocate/settings/index': stub('more-stub'),
        'advocate/settings/display': AdvocateDisplay,
        'advocate/notifications/_layout': AdvocateNotificationsLayout,
        'advocate/notifications/index': AdvocateNotifications,
      },
      { initialUrl: '/advocate/notifications' },
    );
    const list = await screen.findByTestId('notification-list');
    expect(within(list).getByText('Hearing tomorrow')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unread, Hearing tomorrow, Item 14, court room 3' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('read-all'));
    await waitFor(() => expect(screen.queryByTestId('read-all')).toBeNull());
    expect(screen.getByRole('button', { name: 'Hearing tomorrow, Item 14, court room 3' })).toBeTruthy();
  });

  it('opens the item a notification links to and marks it read', async () => {
    const fetchMock = mockApi({
      'GET /account/notifications': {
        body: {
          success: true,
          data: [{ id: 'n1', kind: 'community.comment', title: 'New comment', body: 'Ravi commented', link: { type: 'post', post: 'post-1' }, read: false, created_at: '2026-12-11T09:00:00+00:00' }],
          meta: { unread_count: 1 },
        },
      },
      'POST /account/notifications/n1/read': ok({ id: 'n1', read: true }),
    });
    await renderRouter(
      {
        _layout: rootLayoutFor(makeUser(['advocate'])),
        'advocate/_layout': AdvocateLayout,
        'advocate/index': stub('home-stub'),
        'advocate/settings/_layout': SettingsLayout,
        'advocate/settings/index': stub('more-stub'),
        'advocate/notifications/_layout': AdvocateNotificationsLayout,
        'advocate/notifications/index': AdvocateNotifications,
        'advocate/chat/_layout': AdvocateChatLayout,
        'advocate/chat/index': stub('chat-stub'),
        'advocate/chat/community/[uuid]/index': stub('post-stub'),
      },
      { initialUrl: '/advocate/notifications' },
    );
    await fireEvent.press(await screen.findByTestId('notification-n1'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/chat/community/post-1'));
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/account/notifications/n1/read') && (init as RequestInit | undefined)?.method === 'POST')).toBe(true);
  });
});

// ── Floating buttons ─────────────────────────────────────────────────────

describe('floating buttons', () => {
  const phones: [string, number, number][] = [
    ['small phone', 0, 0],
    ['phone with home indicator', 34, 0],
    ['phone in a notch landscape inset', 21, 44],
  ];

  it.each(phones)('stacks New chat above the AI button without overlap (%s)', (_name, insetBottom, insetRight) => {
    const { ai, action } = fabLayout({ navigation: 'bottom', insetBottom, insetRight, showAi: true, showAction: true });
    expect(ai).not.toBeNull();
    expect(action).not.toBeNull();
    if (!ai || !action) return;
    // Above the tab bar and the home indicator, on the same right edge.
    expect(ai.bottom).toBe(bottomBarHeight(insetBottom) + FAB_MARGIN);
    expect(ai.right).toBe(insetRight + FAB_MARGIN);
    expect(action.right).toBe(ai.right);
    // The action is above the AI button with a gap, never on top of it.
    expect(action.bottom).toBe(ai.bottom + ai.size + FAB_GAP);
    expect(framesOverlap(ai, action)).toBe(false);
    expect(FAB_SIZE).toBeGreaterThanOrEqual(tokens.layout.touchTarget);
  });

  it('uses the AI slot for the action when there is no AI button', () => {
    const { ai, action } = fabLayout({ navigation: 'bottom', insetBottom: 34, insetRight: 0, showAi: false, showAction: true });
    expect(ai).toBeNull();
    expect(action?.bottom).toBe(bottomBarHeight(34) + FAB_MARGIN);
  });

  it('floats only the New chat button on the phone chat screen (the AI button is on the home screen only)', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(375, 667));
    mockApi({ 'GET /chat/conversations?filter=all&page=1': ok({ items: [], pagination: { page: 1, per_page: 15, total: 0, last_page: 1 }, unread: { conversations: 0, messages: 0 } }) });
    await renderRouter(
      {
        _layout: rootLayoutFor(makeUser(['advocate'], { permissions: ['portal.advocate.access', 'ai.assistant.use'] })),
        'advocate/_layout': AdvocateLayout,
        'advocate/index': stub('home-stub'),
        'advocate/chat/_layout': AdvocateChatLayout,
        'advocate/chat/index': AdvocateChatHome,
      },
      { initialUrl: '/advocate/chat' },
    );
    // "New chat" floats at the bottom right (owner request 2026-12-22); the AI button does not.
    const action = await screen.findByTestId('chat-new');
    expect(action.props.accessibilityLabel).toBe('New chat');
    expect(screen.queryByTestId('header-action-chat-new')).toBeNull();
    expect(screen.queryByTestId('fab-ai')).toBeNull();
  });

  it('shows no AI button to an advocate without the AI permission', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(375, 667));
    mockApi({});
    await renderRouter(
      {
        _layout: rootLayoutFor(makeUser(['advocate'])),
        'advocate/_layout': AdvocateLayout,
        'advocate/index': stub('home-stub'),
      },
      { initialUrl: '/advocate' },
    );
    expect(await screen.findByText('home-stub')).toBeTruthy();
    expect(screen.queryByTestId('fab-ai')).toBeNull();
  });
});

// ── Text size ────────────────────────────────────────────────────────────

describe('text size', () => {
  it('scales Text (and explicit font sizes) by the chosen size, and remembers the choice', async () => {
    await render(
      <>
        <Text testID="body">Body</Text>
        <Text testID="custom" style={{ fontSize: 20, lineHeight: 28 }}>
          Custom
        </Text>
      </>,
    );
    const size = () => StyleSheet.flatten(rntlScreen.getByTestId('body').props.style).fontSize;
    expect(size()).toBe(tokens.fontSize.md);

    await act(async () => setFontSize('xlarge'));
    expect(size()).toBe(Math.round(tokens.fontSize.md * FONT_SCALES.xlarge));
    expect(StyleSheet.flatten(rntlScreen.getByTestId('custom').props.style)).toMatchObject({ fontSize: Math.round(20 * 1.3), lineHeight: Math.round(28 * 1.3) });
    expect(await AsyncStorage.getItem(FONT_SIZE_STORAGE_KEY)).toBe('xlarge');

    await act(async () => setFontSize('small'));
    expect(size()).toBe(Math.round(tokens.fontSize.md * FONT_SCALES.small));

    // Restored on start.
    await AsyncStorage.setItem(FONT_SIZE_STORAGE_KEY, 'large');
    await act(() => restoreSavedFontSize());
    expect(getFontSize()).toBe('large');
  });
});

// ── Profile drawer ───────────────────────────────────────────────────────

describe('profile drawer', () => {
  it('shows the person and their role, changes the text size and signs out', async () => {
    await saveSession({ token: '1|lw_saved', expiresAt: null });
    const user = makeUser(['advocate'], { name: 'Asha Verma' });
    const fetchMock = mockApi({ 'GET /auth/me': ok(user), 'POST /auth/logout': ok(null) });
    const client: QueryClient = testQueryClient();
    function RestoringRoot() {
      return (
        <AppProviders queryClient={client}>
          <Slot />
        </AppProviders>
      );
    }
    await renderRouter(
      {
        _layout: RestoringRoot,
        '(auth)/welcome': stub('welcome-stub'),
        'advocate/_layout': AdvocateLayout,
        'advocate/index': stub('home-stub'),
      },
      { initialUrl: '/advocate' },
    );
    await screen.findByText('home-stub');

    await fireEvent.press(screen.getByTestId('open-profile-drawer'));
    expect(await screen.findByTestId('drawer-name')).toHaveTextContent('Asha Verma');
    expect(screen.getByTestId('drawer-role')).toHaveTextContent('Advocate');
    expect(screen.queryByTestId('drawer-link-admin')).toBeNull();

    // Language and text size live in More → Display, not in the drawer.
    expect(screen.queryByTestId('drawer-font-size')).toBeNull();

    await fireEvent.press(screen.getByTestId('drawer-sign-out'));
    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/auth/logout'))).toBe(true);
  });
});
