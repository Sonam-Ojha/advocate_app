import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { NotoSansDevanagari_400Regular } from '@expo-google-fonts/noto-sans-devanagari/400Regular';
import { NotoSansDevanagari_500Medium } from '@expo-google-fonts/noto-sans-devanagari/500Medium';
import { NotoSansDevanagari_600SemiBold } from '@expo-google-fonts/noto-sans-devanagari/600SemiBold';
import { NotoSansDevanagari_700Bold } from '@expo-google-fonts/noto-sans-devanagari/700Bold';

export type FontWeight = 'regular' | 'medium' | 'semibold' | 'bold';
export type FontScript = 'latin' | 'devanagari';

/** Font files bundled with the app (no network download), loaded in the root layout. */
export const fontAssets = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  NotoSansDevanagari_400Regular,
  NotoSansDevanagari_500Medium,
  NotoSansDevanagari_600SemiBold,
  NotoSansDevanagari_700Bold,
};

const FAMILIES: Record<FontScript, Record<FontWeight, keyof typeof fontAssets>> = {
  latin: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
  },
  devanagari: {
    regular: 'NotoSansDevanagari_400Regular',
    medium: 'NotoSansDevanagari_500Medium',
    semibold: 'NotoSansDevanagari_600SemiBold',
    bold: 'NotoSansDevanagari_700Bold',
  },
};

/** Locales written in Devanagari (Hindi today; Marathi, Nepali… later). */
const DEVANAGARI_LOCALES = new Set(['hi', 'mr', 'ne', 'sa']);

export function scriptForLocale(locale: string | undefined): FontScript {
  const base = (locale ?? '').toLowerCase().split('-')[0];
  return DEVANAGARI_LOCALES.has(base) ? 'devanagari' : 'latin';
}

/**
 * Weight-specific family name. Custom fonts are registered per weight, so
 * screens set the family (not `fontWeight`) to get the right face on
 * Android and iOS.
 */
export function fontFamilyFor(weight: FontWeight, locale: string | undefined): string {
  return FAMILIES[scriptForLocale(locale)][weight];
}
