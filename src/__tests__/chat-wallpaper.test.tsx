import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen as rntlScreen } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import ChatLayout from '@/app/advocate/chat/_layout';
import AdvocateChatWallpaper from '@/app/advocate/chat/wallpaper';
import AdvocateDisplay from '@/app/advocate/settings/display';
import { ChatBackground } from '@/features/chat/ChatBackground';
import { chatRoutes } from '@/features/chat/routes';
import { WALLPAPER_PATTERNS, loadWallpapers, wallpaperFor, wallpaperKey, withWallpaper, type SavedWallpapers } from '@/features/chat/wallpaper';
import { SectionStack } from '@/navigation/SectionStack';
import { makeUser, mockApi, rootLayoutFor } from '@/test/utils';

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(() => Promise.resolve({ canceled: false, assets: [{ uri: 'file:///picked.jpg', mimeType: 'image/jpeg' }] })),
}));

const user = makeUser(['advocate']);
const KEY = wallpaperKey(user.uuid);

it('draws every doodle and pattern', async () => {
  expect(WALLPAPER_PATTERNS.length).toBe(15);
  for (const pattern of WALLPAPER_PATTERNS) {
    const { unmount } = await render(<ChatBackground wallpaper={{ kind: 'color', color: 'mint', pattern }} scale={0.5} testID={`bg-${pattern}`} />);
    expect(rntlScreen.getByTestId(`bg-${pattern}`)).toBeTruthy();
    await unmount();
  }
});

const stub = (label: string) =>
  function Stub() {
    return <Text>{label}</Text>;
  };

function routes() {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': stub('welcome-stub'),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': stub('home-stub'),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': stub('settings-stub'),
    'advocate/settings/display': AdvocateDisplay,
    'advocate/chat/_layout': ChatLayout,
    'advocate/chat/index': stub('chat-home-stub'),
    'advocate/chat/wallpaper': AdvocateChatWallpaper,
  };
}

async function stored(): Promise<SavedWallpapers> {
  return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as SavedWallpapers;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockApi({});
});

describe('chat wallpaper store', () => {
  it('uses a chat’s own wallpaper, else the one for every chat', () => {
    let saved: SavedWallpapers = { all: null, chats: {} };
    expect(wallpaperFor(saved, 'c1')).toBeNull();
    saved = withWallpaper(saved, 'all', { kind: 'color', color: 'sky', pattern: null });
    saved = withWallpaper(saved, 'c1', { kind: 'color', color: 'rose', pattern: 'dots' });
    expect(wallpaperFor(saved, 'c1')).toEqual({ kind: 'color', color: 'rose', pattern: 'dots' });
    expect(wallpaperFor(saved, 'c2')).toEqual({ kind: 'color', color: 'sky', pattern: null });
    saved = withWallpaper(saved, 'c1', null);
    expect(saved.chats).toEqual({});
  });

  it('ignores anything stored that is not a wallpaper', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ all: { kind: 'color', color: 'neon', pattern: null }, chats: { c1: { kind: 'photo', uri: 'file:///a.jpg', dim: true }, c2: 'x' } }));
    expect(await loadWallpapers(user.uuid)).toEqual({ all: null, chats: { c1: { kind: 'photo', uri: 'file:///a.jpg', dim: true } } });
  });

  it('builds the screen links for every chat and for one chat', () => {
    expect(chatRoutes('advocate').wallpaper()).toBe('/advocate/chat/wallpaper');
    expect(chatRoutes('client').wallpaper('c1', 'Meera Nair')).toBe('/client/chat/wallpaper?chat=c1&name=Meera%20Nair');
  });
});

describe('chat wallpaper screen', () => {
  it('opens from Appearance and applies a colour, a pattern and a photo for every chat', async () => {
    await renderRouter(routes(), { initialUrl: '/advocate/settings/display' });
    await fireEvent.press(await screen.findByTestId('open-chat-wallpaper'));

    expect(await screen.findByTestId('chat-wallpaper-screen')).toBeTruthy();
    // No choice for one chat when opened from Appearance.
    expect(screen.queryByTestId('wallpaper-scope')).toBeNull();
    expect(screen.queryByTestId('wallpaper-preview-background')).toBeNull();

    await fireEvent.press(screen.getByTestId('wallpaper-color-sky'));
    await waitFor(async () => expect((await stored()).all).toEqual({ kind: 'color', color: 'sky', pattern: null }));
    await waitFor(() => expect(screen.getByTestId('wallpaper-preview-background')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('wallpaper-pattern-dots'));
    await waitFor(async () => expect((await stored()).all).toEqual({ kind: 'color', color: 'sky', pattern: 'dots' }));
    await fireEvent.press(screen.getByTestId('wallpaper-pattern-legal'));
    await waitFor(async () => expect((await stored()).all).toEqual({ kind: 'color', color: 'sky', pattern: 'legal' }));

    await fireEvent.press(screen.getByTestId('wallpaper-photo'));
    await waitFor(async () => expect((await stored()).all).toMatchObject({ kind: 'photo', dim: false }));
    await fireEvent.press(await screen.findByTestId('wallpaper-dim'));
    await waitFor(async () => expect((await stored()).all).toMatchObject({ kind: 'photo', dim: true }));

    await fireEvent.press(screen.getByTestId('wallpaper-default'));
    await waitFor(async () => expect((await stored()).all).toBeNull());
  });

  it('sets a wallpaper for one chat and goes back to the one for every chat', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ all: { kind: 'color', color: 'mint', pattern: null }, chats: {} }));
    await renderRouter(routes(), { initialUrl: '/advocate/chat/wallpaper?chat=c1&name=Meera%20Nair' });

    expect(await screen.findByRole('radio', { name: 'Only Meera Nair' })).toBeSelected();
    await fireEvent.press(screen.getByTestId('wallpaper-color-rose'));
    await waitFor(async () => expect(await stored()).toEqual({ all: { kind: 'color', color: 'mint', pattern: null }, chats: { c1: { kind: 'color', color: 'rose', pattern: null } } }));

    await fireEvent.press(await screen.findByTestId('wallpaper-use-all'));
    await waitFor(async () => expect((await stored()).chats).toEqual({}));
    await waitFor(() => expect(screen.queryByTestId('wallpaper-use-all')).toBeNull());
  });
});
