/**
 * Applies the colour scheme to the whole app (Phase 15, D1).
 *
 * Everything below this provider is re-mounted when the scheme changes (keyed by the scheme), so
 * memoised elements and module-level styles (`themedStyles`) are drawn again with the new colours.
 * The query cache and the session sit above it and are kept. It also sets the navigation theme,
 * the status bar style and the system background behind the app.
 */
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider, type Theme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';

import { AuthContext } from '@/features/auth/context';

import { followSystemScheme, setSchemeOverride, setThemePreference, useColorSchemeValue, useThemePreference, type ColorScheme, type ThemePreference } from './scheme';
import { tokens } from './tokens';

export interface ThemeContextValue {
  /** The scheme drawn now. */
  scheme: ColorScheme;
  /** The person's choice. */
  preference: ThemePreference;
  /** Changes the choice on this device (the ThemeSync also saves it on the server). */
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  scheme: 'light',
  preference: 'system',
  setPreference: (preference) => setThemePreference(preference),
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/** React Navigation colours from the tokens of the active scheme. */
export function navigationTheme(scheme: ColorScheme): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = tokens.color;
  return {
    ...base,
    dark: scheme === 'dark',
    colors: {
      ...base.colors,
      primary: c.primary,
      background: c.background,
      card: c.surface,
      text: c.foreground,
      border: c.border,
      notification: c.danger,
    },
  };
}

export function ThemeProvider({ children, onSchemeChange }: { children: ReactNode; onSchemeChange?: (scheme: ColorScheme) => void }) {
  // Signed out (welcome, sign-in, registration): always light. The context is read directly so the
  // provider also works without an AuthProvider (tests).
  const signedOut = useContext(AuthContext)?.status === 'unauthenticated';
  // Set during render, before the scheme is read, so the signed-out screens never flash dark.
  setSchemeOverride(signedOut ? 'light' : null);

  const scheme = useColorSchemeValue();
  const preference = useThemePreference();

  useEffect(() => followSystemScheme(), []);

  useEffect(() => {
    // The window behind the app (visible while screens slide and under the keyboard).
    try {
      void SystemUI.setBackgroundColorAsync(tokens.color.background).catch(() => undefined);
    } catch {
      // Not available on this platform.
    }
    onSchemeChange?.(scheme);
  }, [scheme, onSchemeChange]);

  const value = useMemo<ThemeContextValue>(() => ({ scheme, preference, setPreference: (next) => setThemePreference(next) }), [scheme, preference]);
  const navTheme = useMemo(() => navigationTheme(scheme), [scheme]);

  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navTheme}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <SchemeBoundary key={scheme}>{children}</SchemeBoundary>
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

function SchemeBoundary({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
