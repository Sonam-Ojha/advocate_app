import type { ConfigContext, ExpoConfig } from 'expo/config';

import tokens from './src/theme/tokens.json';

/**
 * Dynamic Expo configuration.
 *
 * Branding and store identifiers come from environment variables (see
 * .env.example) so the app can be white-labelled per deployment without code
 * changes. Values here are build-time only; runtime branding is also fetched
 * from the API (GET /api/v1/config).
 */
const env = (key: string, fallback: string): string => {
  const value = process.env[key];
  return value && value.trim() !== '' ? value.trim() : fallback;
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: env('APP_DISPLAY_NAME', 'LegalWorkspace'),
  slug: env('APP_SLUG', 'legalworkspace'),
  version: '0.1.0',
  scheme: env('APP_SCHEME', 'legalworkspace'),
  // Portrait and landscape on phones and tablets.
  orientation: 'default',
  icon: './assets/images/icon.png',
  // Light, dark or follow the system (Phase 15, D1): the app picks the scheme itself.
  userInterfaceStyle: 'automatic',
  backgroundColor: tokens.color.background,
  ios: {
    bundleIdentifier: env('IOS_BUNDLE_IDENTIFIER', 'com.risodev.legalworkspace'),
    supportsTablet: true,
    // iPad multitasking (Split View / Slide Over) requires a non-fullscreen app.
    requireFullScreen: false,
    icon: './assets/expo.icon',
  },
  android: {
    package: env('ANDROID_PACKAGE', 'com.risodev.legalworkspace'),
    adaptiveIcon: {
      backgroundColor: tokens.color.surface,
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-localization',
    // Sign-in token lives in the iOS Keychain / Android Keystore.
    'expo-secure-store',
    // Document scanning (Phase 06): camera and photo picker. $(PRODUCT_NAME) is the app's display name.
    [
      'expo-image-picker',
      {
        cameraPermission: 'Allow $(PRODUCT_NAME) to use the camera to scan paper documents into your cases.',
        photosPermission: 'Allow $(PRODUCT_NAME) to use your photos to add scanned pages to your cases.',
        microphonePermission: false,
      },
    ],
    // Opening and saving downloaded documents.
    'expo-sharing',
    // Voice messages in chat (Phase 14): microphone only while recording.
    [
      'expo-audio',
      {
        microphonePermission: 'Allow $(PRODUCT_NAME) to use the microphone to record voice messages in chat.',
      },
    ],
    [
      'expo-splash-screen',
      {
        // Phase 15 (D12): the splash follows the system scheme with the token backgrounds.
        backgroundColor: tokens.color.background,
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
        dark: {
          backgroundColor: tokens.colorDark.background,
          image: './assets/images/splash-icon.png',
        },
      },
    ],
    // App lock with biometrics (Phase 15, D7): unlocks the session already on the device; nothing biometric is stored.
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Allow $(PRODUCT_NAME) to use Face ID to unlock the app.',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    companyName: env('APP_COMPANY_NAME', 'RisoDev'),
  },
});
