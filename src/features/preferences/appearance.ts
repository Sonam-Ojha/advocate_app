/**
 * Theme and text size choices (Phase 15, D1, D2): applied on this device at once, remembered
 * locally for start-up and saved on the server for the person's other devices.
 */
import { useEffect } from 'react';

import { useAuth } from '@/features/auth/context';
import { FONT_SIZES, setFontSize, useFontSize, type FontSizeChoice } from '@/lib/fontScale';
import { isThemePreference, setThemePreference, useThemePreference, type ThemePreference } from '@/theme/scheme';

import { useUpdatePreferences } from './queries';

/** Applies the server's theme and text size when the signed-in user (auth/me) arrives or changes. */
export function PreferenceSync() {
  const { user } = useAuth();
  const theme = user?.preferences?.theme;
  const fontSize = user?.preferences?.font_size;
  useEffect(() => {
    if (isThemePreference(theme)) setThemePreference(theme);
  }, [theme]);
  useEffect(() => {
    if (fontSize && (FONT_SIZES as readonly string[]).includes(fontSize)) setFontSize(fontSize);
  }, [fontSize]);
  return null;
}

/** The theme choice and a setter that also saves it on the server when signed in. */
export function useThemeChoice(): [ThemePreference, (next: ThemePreference) => void] {
  const preference = useThemePreference();
  const { user } = useAuth();
  const update = useUpdatePreferences();
  return [
    preference,
    (next) => {
      setThemePreference(next);
      if (user) update.mutate({ theme: next });
    },
  ];
}

/** The text size choice and a setter that also saves it on the server when signed in. */
export function useFontSizeChoice(): [FontSizeChoice, (next: FontSizeChoice) => void] {
  const size = useFontSize();
  const { user } = useAuth();
  const update = useUpdatePreferences();
  return [
    size,
    (next) => {
      setFontSize(next);
      if (user) update.mutate({ font_size: next });
    },
  ];
}
