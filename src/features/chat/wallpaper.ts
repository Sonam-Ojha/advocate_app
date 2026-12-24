/**
 * Chat wallpaper (2026-12-24), WhatsApp-style: a soft colour, optionally with a light pattern, or a photo from the
 * gallery (optionally dimmed so messages stay readable). One wallpaper for every chat, and any chat can have its own.
 * Kept on this device only, per person (AsyncStorage `lw.chatWallpaper.<userUuid>`); photos are copied into the app's
 * documents folder so they survive cache clean-ups (the web keeps a data URL).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { useAuth } from '@/features/auth/context';
import { WALLPAPER_SHADES } from '@/theme/wallpaperPalette';

export const WALLPAPER_COLORS = ['mint', 'sky', 'lavender', 'peach', 'sand', 'rose', 'slate'] as const;
export const WALLPAPER_DOODLES = ['legal', 'fun', 'nature', 'space', 'travel'] as const;
export const WALLPAPER_SHAPES = ['dots', 'lines', 'grid', 'waves', 'zigzag', 'honeycomb', 'diamonds', 'bubbles', 'plus', 'confetti'] as const;
export const WALLPAPER_PATTERNS = [...WALLPAPER_DOODLES, ...WALLPAPER_SHAPES] as const;
export type WallpaperColor = (typeof WALLPAPER_COLORS)[number];
export type WallpaperPattern = (typeof WALLPAPER_PATTERNS)[number];

/** Light and dark shade of each colour (defined in the theme). */
export const COLOR_SHADES: Record<WallpaperColor, { light: string; dark: string }> = WALLPAPER_SHADES;

export type Wallpaper =
  | { kind: 'color'; color: WallpaperColor; pattern: WallpaperPattern | null }
  | { kind: 'photo'; uri: string; dim: boolean };

export interface SavedWallpapers {
  all: Wallpaper | null;
  chats: Record<string, Wallpaper>;
}

const EMPTY: SavedWallpapers = { all: null, chats: {} };

export function wallpaperKey(userUuid: string): string {
  return `lw.chatWallpaper.${userUuid}`;
}

function valid(value: unknown): value is Wallpaper {
  if (!value || typeof value !== 'object') return false;
  const w = value as Record<string, unknown>;
  if (w.kind === 'photo') return typeof w.uri === 'string' && w.uri !== '' && typeof w.dim === 'boolean';
  return (
    w.kind === 'color' &&
    (WALLPAPER_COLORS as readonly unknown[]).includes(w.color) &&
    (w.pattern === null || (WALLPAPER_PATTERNS as readonly unknown[]).includes(w.pattern))
  );
}

export async function loadWallpapers(userUuid: string): Promise<SavedWallpapers> {
  try {
    const raw = await AsyncStorage.getItem(wallpaperKey(userUuid));
    const parsed = raw ? (JSON.parse(raw) as Partial<SavedWallpapers>) : {};
    const chats: Record<string, Wallpaper> = {};
    for (const [uuid, value] of Object.entries(parsed.chats ?? {})) if (valid(value)) chats[uuid] = value;
    return { all: valid(parsed.all) ? parsed.all : null, chats };
  } catch {
    return EMPTY;
  }
}

/** The wallpaper a chat shows: its own, else the one for every chat, else none. */
export function wallpaperFor(saved: SavedWallpapers, chat?: string | null): Wallpaper | null {
  return (chat ? saved.chats[chat] : undefined) ?? saved.all;
}

/** `scope` is "all" or a conversation uuid; `null` removes that wallpaper. */
export function withWallpaper(saved: SavedWallpapers, scope: string, value: Wallpaper | null): SavedWallpapers {
  if (scope === 'all') return { ...saved, all: value };
  const chats = { ...saved.chats };
  if (value) chats[scope] = value;
  else delete chats[scope];
  return { ...saved, chats };
}

export function useWallpapers() {
  const { user } = useAuth();
  const userUuid = user?.uuid ?? null;
  const queryClient = useQueryClient();
  const queryKey = ['chat-wallpaper', userUuid] as const;
  const query = useQuery({ queryKey, queryFn: () => loadWallpapers(userUuid as string), enabled: userUuid !== null, staleTime: Infinity });
  const save = useMutation({
    mutationFn: async ({ scope, value }: { scope: string; value: Wallpaper | null }) => {
      const current = queryClient.getQueryData<SavedWallpapers>(queryKey) ?? EMPTY;
      const next = withWallpaper(current, scope, value);
      if (userUuid) await AsyncStorage.setItem(wallpaperKey(userUuid), JSON.stringify(next));
      return next;
    },
    onSuccess: (next) => queryClient.setQueryData(queryKey, next),
  });
  return { saved: query.data ?? EMPTY, save };
}

/** The wallpaper to draw behind one conversation. */
export function useChatWallpaper(chat: string | null | undefined): Wallpaper | null {
  const { saved } = useWallpapers();
  return wallpaperFor(saved, chat);
}

/** A photo from the gallery, kept where it will still be next week. Null when the person cancels. */
export async function pickWallpaperPhoto(): Promise<string | null> {
  const web = Platform.OS === 'web';
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: web ? 0.5 : 0.8, exif: false, base64: web });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  if (web) return asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : asset.uri;
  try {
    const source = new File(asset.uri);
    if (!source.exists) return asset.uri;
    const folder = new Directory(Paths.document, 'wallpapers');
    if (!folder.exists) folder.create();
    const target = new File(folder, `wallpaper-${Date.now()}.jpg`);
    source.copy(target);
    return target.uri;
  } catch {
    return asset.uri;
  }
}
