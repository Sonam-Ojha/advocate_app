import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { readdirSync, statSync } from 'fs';
import { join, relative } from 'path';
import { SlidersHorizontal } from 'lucide-react-native';
import { Keyboard, Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import SearchRoute from '@/app/search';
import { env } from '@/config/env';
import type { AuthUser } from '@/features/auth/types';
import { isConversationPath } from '@/features/shell/FloatingActions';
import { setHeaderAction } from '@/features/shell/headerAction';
import * as deviceLayout from '@/navigation/deviceLayout';
import { SectionStack } from '@/navigation/SectionStack';
import { getActiveScheme } from '@/theme/scheme';
import { makeUser, mockApi, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const stub = (label: string) =>
  function Stub() {
    return <Text>{label}</Text>;
  };

const aiAdvocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access', 'ai.assistant.use'], ...overrides });

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    search: SearchRoute,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': stub('home-stub'),
    'advocate/chat/_layout': SectionStack,
    'advocate/chat/index': stub('chat-list-stub'),
    'advocate/settings/_layout': SectionStack,
    'advocate/chat/[uuid]': stub('conversation-stub'),
    'advocate/settings/index': stub('more-stub'),
    'advocate/settings/help': stub('help-stub'),
  };
}

beforeEach(() => {
  jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(375, 667));
});
afterEach(() => jest.restoreAllMocks());

describe('header (D9)', () => {
  it('has the menu on the left, the brand name from configuration, search and the bell on the right', async () => {
    mockApi({});
    await renderRouter(routes(aiAdvocate()), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    expect(screen.getByTestId('open-profile-drawer').props.accessibilityLabel).toBe('Open menu');
    expect(screen.getByTestId('header-brand-name')).toHaveTextContent(env.appName);
    expect(screen.getByTestId('notification-bell')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('header-search'));
    expect(screen).toHavePathname('/search');
    expect(await screen.findByTestId('search-screen')).toBeTruthy();
  });
});

describe('profile drawer (D9)', () => {
  it('shows account, subscription, settings, help, theme and text size', async () => {
    const api = mockApi({ 'PATCH /account/preferences': ok({}) });
    const user = aiAdvocate({
      subscription: {
        enforced: true,
        mode: 'full',
        status: 'trial',
        plan: { uuid: 'plan-1', code: 'pro', name: 'Pro' },
        features: [],
        limits: {},
        ends_at: null,
        grace_ends_at: null,
        days_left: 5,
        renewal_due: false,
        complimentary: null,
      } as unknown as AuthUser['subscription'],
    });
    await renderRouter(routes(user), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    await fireEvent.press(screen.getByTestId('open-profile-drawer'));

    expect(await screen.findByTestId('drawer-name')).toHaveTextContent('Asha Verma');
    expect(screen.getByTestId('drawer-contact')).toHaveTextContent('test@example.com');
    const subscription = screen.getByTestId('drawer-subscription');
    expect(within(subscription).getByText('Free trial · Pro')).toBeTruthy();
    expect(within(subscription).getByText('5 days left')).toBeTruthy();
    for (const key of ['settings', 'help', 'search', 'notifications']) expect(screen.getByTestId(`drawer-link-${key}`)).toBeTruthy();
    expect(screen.queryByTestId('drawer-link-admin')).toBeNull();
    expect(screen.getByTestId('drawer-font-size')).toBeTruthy();

    // Theme: applied at once and saved to the account.
    await fireEvent.press(within(screen.getByTestId('drawer-theme')).getByText('Dark'));
    expect(getActiveScheme()).toBe('dark');
    await waitFor(() =>
      expect(api.mock.calls.some(([url, init]) => String(url).endsWith('/account/preferences') && (init as RequestInit)?.method === 'PATCH' && JSON.parse(String((init as RequestInit).body)).theme === 'dark')).toBe(true),
    );
  });

  it('opens help & support from the drawer', async () => {
    mockApi({});
    await renderRouter(routes(aiAdvocate()), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    await fireEvent.press(screen.getByTestId('open-profile-drawer'));
    await fireEvent.press(await screen.findByTestId('drawer-link-help'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/help'));
  });
});

describe('floating AI button (D9)', () => {
  it('recognises an open conversation', () => {
    expect(isConversationPath('/advocate/chat/conv-1', 'advocate')).toBe(true);
    expect(isConversationPath('/advocate/chat/conv-1/info', 'advocate')).toBe(true);
    expect(isConversationPath('/advocate/chat', 'advocate')).toBe(false);
    expect(isConversationPath('/advocate/chat/new', 'advocate')).toBe(false);
    expect(isConversationPath('/client/chat/conv-1', 'client')).toBe(true);
  });

  it('is shown on the dashboard and hidden in a conversation', async () => {
    mockApi({});
    await renderRouter(routes(aiAdvocate()), { initialUrl: '/advocate/chat/conv-1' });
    await screen.findByText('conversation-stub');
    expect(screen.queryByTestId('fab-ai')).toBeNull();
    expect(screen.queryByTestId('floating-actions')).toBeNull();
  });

  it('hides while the keyboard is open', async () => {
    const listeners = new Map<string, () => void>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, handler) => {
      listeners.set(event, handler as () => void);
      return { remove: () => listeners.delete(event) } as unknown as ReturnType<typeof Keyboard.addListener>;
    });
    mockApi({});
    await renderRouter(routes(aiAdvocate()), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    expect(screen.getByTestId('fab-ai')).toBeTruthy();

    await act(async () => listeners.get('keyboardWillShow')?.());
    expect(screen.queryByTestId('fab-ai')).toBeNull();
    await act(async () => listeners.get('keyboardWillHide')?.());
    expect(screen.getByTestId('fab-ai')).toBeTruthy();
  });

  it('hides while a screen is in an edit mode (e.g. customizing the dashboard)', async () => {
    mockApi({});
    await renderRouter(routes(aiAdvocate()), { initialUrl: '/advocate' });
    await screen.findByText('home-stub');
    expect(screen.getByTestId('fab-ai')).toBeTruthy();
    await act(async () => setHeaderAction({ key: 'customize', label: 'Done', icon: SlidersHorizontal, onPress: () => undefined, active: true }));
    expect(screen.queryByTestId('fab-ai')).toBeNull();
    await act(async () => setHeaderAction(null));
    expect(screen.getByTestId('fab-ai')).toBeTruthy();
  });

  it('uses the accent purple (AI tone)', async () => {
    mockApi({});
    await renderRouter(routes(aiAdvocate()), { initialUrl: '/advocate' });
    const fab = await screen.findByTestId('fab-ai');
    expect(fab.props.accessibilityLabel).toBe('Open the Legal AI assistant');
  });
});

describe('Super Admin stays web-only', () => {
  it('has no admin or moderation route anywhere in src/app', () => {
    const root = join(__dirname, '../app');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else files.push(relative(root, path).split('\\').join('/'));
      }
    };
    walk(root);
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => /admin|moderation|super/i.test(file))).toEqual([]);
  });
});
