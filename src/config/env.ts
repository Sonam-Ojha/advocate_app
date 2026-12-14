/**
 * Typed access to EXPO_PUBLIC_* variables.
 *
 * Expo inlines `process.env.EXPO_PUBLIC_X` at build time, so each variable
 * must be referenced with a static property access (no dynamic keys).
 */
function clean(value: string | undefined, fallback: string): string {
  return value && value.trim() !== '' ? value.trim() : fallback;
}

export const env = {
  apiBaseUrl: clean(process.env.EXPO_PUBLIC_API_BASE_URL, 'http://localhost:8000').replace(/\/+$/, ''),
  apiVersion: clean(process.env.EXPO_PUBLIC_API_VERSION, 'v1'),
  appName: clean(process.env.EXPO_PUBLIC_APP_NAME, 'LegalWorkspace'),
  companyName: clean(process.env.EXPO_PUBLIC_COMPANY_NAME, 'RisoDev'),
  defaultLocale: clean(process.env.EXPO_PUBLIC_DEFAULT_LOCALE, 'en'),
  /** EAS project id for Expo push tokens (Phase 07); '' = push registration is off. */
  easProjectId: clean(process.env.EXPO_PUBLIC_EAS_PROJECT_ID, ''),
  /** Laravel Reverb (Phase 14 real-time chat). The app key is public (Pusher protocol); '' = real-time is off. */
  reverbKey: clean(process.env.EXPO_PUBLIC_REVERB_APP_KEY, ''),
  reverbHost: clean(process.env.EXPO_PUBLIC_REVERB_HOST, ''),
  reverbPort: clean(process.env.EXPO_PUBLIC_REVERB_PORT, ''),
  reverbScheme: clean(process.env.EXPO_PUBLIC_REVERB_SCHEME, ''),
} as const;
