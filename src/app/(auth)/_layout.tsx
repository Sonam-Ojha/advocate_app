import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { takeAfterSignIn } from '@/features/auth/afterSignIn';
import { useAuth } from '@/features/auth/context';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

/** Stack for signed-out screens: welcome, sign-in, registration, forgot password. */
export default function AuthLayout() {
  const { t, i18n } = useTranslation();
  const { status } = useAuth();
  const router = useRouter();

  // Signed in (restored session or a sign-in on these screens): go to the role area.
  useEffect(() => {
    if (status === 'authenticated') router.replace(takeAfterSignIn() ?? '/');
  }, [status, router]);

  return (
    <>
      {/* Light status bar text over the violet brand header. */}
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          // The brand and the title are on the page itself (AuthForm); the header only carries Back,
          // drawn in white over the brand gradient.
          headerTitle: () => null,
          headerTransparent: true,
          headerStyle: { backgroundColor: 'transparent' },
          headerTintColor: tokens.palette.surface,
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: { fontFamily: fontFamilyFor('semibold', i18n.language), color: tokens.color.foreground },
          contentStyle: { backgroundColor: tokens.color.background },
        }}
      >
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ title: t('auth.signInTitle') }} />
        <Stack.Screen name="register" options={{ title: t('auth.registerTitle') }} />
        <Stack.Screen name="forgot-password" options={{ title: t('auth.forgotTitle') }} />
      </Stack>
    </>
  );
}
