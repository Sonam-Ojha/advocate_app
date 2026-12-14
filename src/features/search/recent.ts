/**
 * Recent searches (Phase 15, D5): kept on this device only, per person
 * (AsyncStorage `lw.recentSearches.<userUuid>`), never sent to the server; clearable.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

export const RECENT_LIMIT = 8;

export function recentSearchKey(userUuid: string): string {
  return `lw.recentSearches.${userUuid}`;
}

export async function loadRecentSearches(userUuid: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(recentSearchKey(userUuid));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

/** Newest first, no duplicates (ignoring case), at most eight. */
export function withRecent(list: string[], query: string): string[] {
  const clean = query.trim();
  if (!clean) return list;
  return [clean, ...list.filter((item) => item.toLocaleLowerCase() !== clean.toLocaleLowerCase())].slice(0, RECENT_LIMIT);
}

export function useRecentSearches(userUuid: string | null) {
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    if (!userUuid) return;
    let active = true;
    void loadRecentSearches(userUuid).then((list) => {
      if (active) setItems(list);
    });
    return () => {
      active = false;
    };
  }, [userUuid]);

  const persist = useCallback(
    (next: string[]) => {
      setItems(next);
      if (!userUuid) return;
      void (next.length === 0 ? AsyncStorage.removeItem(recentSearchKey(userUuid)) : AsyncStorage.setItem(recentSearchKey(userUuid), JSON.stringify(next))).catch(() => undefined);
    },
    [userUuid],
  );

  return {
    items,
    add: (query: string) => persist(withRecent(items, query)),
    remove: (query: string) => persist(items.filter((item) => item !== query)),
    clear: () => persist([]),
  };
}
