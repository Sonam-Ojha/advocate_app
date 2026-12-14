/**
 * Supported UI languages. Keep in sync with the web frontend
 * (frontend/src/config/locales.ts) and the backend
 * (config/legalworkspace.php → localization.supported_locales).
 *
 * To add a regional language: add an entry here, add
 * src/locales/<code>/common.json and register it in src/lib/i18n/index.ts.
 */
export interface LocaleDefinition {
  code: string;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LOCALES: readonly LocaleDefinition[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr' },
];

export const FALLBACK_LOCALE = 'en';

export function isSupportedLocale(code: string | null | undefined): code is string {
  return !!code && SUPPORTED_LOCALES.some((l) => l.code === code);
}
