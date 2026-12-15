import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { env } from '@/config/env';
import { FALLBACK_LOCALE, SUPPORTED_LOCALES, isSupportedLocale } from '@/config/locales';
import enCommon from '@/locales/en/common.json';
import hiCommon from '@/locales/hi/common.json';

export const LOCALE_STORAGE_KEY = 'lw.locale';

export const resources = {
  en: { common: enCommon },
  hi: { common: hiCommon },
} as const;

/** First supported language from the device settings, else the default. */
export function detectDeviceLocale(): string {
  for (const locale of getLocales()) {
    if (isSupportedLocale(locale.languageCode)) return locale.languageCode;
  }
  return defaultLocale();
}

/** The app's start language (English unless EXPO_PUBLIC_DEFAULT_LOCALE says otherwise). */
export function defaultLocale(): string {
  return isSupportedLocale(env.defaultLocale) ? env.defaultLocale : FALLBACK_LOCALE;
}

// Start in the default language, not the device's; a language the person picked in the app is
// restored by restoreSavedLocale().
void i18n.use(initReactI18next).init({
  resources,
  lng: defaultLocale(),
  fallbackLng: FALLBACK_LOCALE,
  supportedLngs: SUPPORTED_LOCALES.map((l) => l.code),
  defaultNS: 'common',
  ns: ['common'],
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Applies the language the user picked previously, if any. */
export async function restoreSavedLocale(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(LOCALE_STORAGE_KEY);
    if (isSupportedLocale(saved) && saved !== i18n.language) {
      await i18n.changeLanguage(saved);
    }
  } catch {
    // Storage unavailable: keep the default language.
  }
}

export async function setAppLocale(code: string): Promise<void> {
  if (!isSupportedLocale(code)) return;
  await i18n.changeLanguage(code);
  try {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, code);
  } catch {
    // Non-fatal: the choice still applies for this session.
  }
}

export default i18n;
