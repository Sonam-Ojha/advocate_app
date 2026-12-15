import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CrashBoundary, CrashRouteTracker } from '@/components/CrashBoundary';
import { AnimatedSplash } from '@/features/branding/AnimatedSplash';
import { PlatformGate } from '@/features/platform/PlatformGate';
import { AppLock } from '@/features/security/AppLock';
import { restoreSavedPractice } from '@/lib/api/practiceSelection';
import { installCrashReporter } from '@/lib/crashReporter';
import { restoreSavedFontSize } from '@/lib/fontScale';
import { restoreSavedLocale } from '@/lib/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { fontAssets } from '@/theme/fonts';
import { restoreSavedTheme } from '@/theme/scheme';
import { tokens } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();
// Phase 19 (D9): crashes outside React rendering (global handler, unhandled rejections) are reported from the start.
installCrashReporter();

export default function RootLayout() {
  // Inter + Noto Sans Devanagari are bundled with the app (no network fetch).
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [localeReady, setLocaleReady] = useState(false);
  // The animated splash plays once per cold start, over the first screen.
  const [splashVisible, setSplashVisible] = useState(true);
  const ready = localeReady && (fontsLoaded || !!fontError);

  useEffect(() => {
    // The language, theme and text size remembered on this device, and the practice the advocate
    // worked in last (before the first request and the first frame, so nothing flashes).
    void Promise.all([restoreSavedLocale(), restoreSavedPractice(), restoreSavedFontSize(), restoreSavedTheme()]).finally(() => setLocaleReady(true));
  }, []);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <View style={styles.root}>
      {/* Phase 18: maintenance and required updates cover the app; the app lock stays above them. */}
      <AppProviders
        overlay={
          <>
            <PlatformGate />
            <AppLock />
          </>
        }
        // Outside the theme boundary, so a scheme change does not restart it.
        splash={splashVisible ? <AnimatedSplash onDone={() => setSplashVisible(false)} /> : null}
      >
        <CrashRouteTracker />
        {/* Phase 19 (D9): a screen that throws is reported and replaced by a notice with "Try again". */}
        <CrashBoundary>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tokens.color.background } }} />
        </CrashBoundary>
      </AppProviders>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
