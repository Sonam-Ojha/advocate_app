import AsyncStorage from '@react-native-async-storage/async-storage';

import { SUPPORTED_LOCALES } from '@/config/locales';
import i18n, { LOCALE_STORAGE_KEY, resources, restoreSavedLocale, setAppLocale } from '@/lib/i18n';

function keysOf(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object' ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

describe('mobile i18n', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
    await AsyncStorage.clear();
  });

  it('has a resource bundle for every supported locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(resources).toHaveProperty(locale.code);
    }
  });

  it('keeps Hindi keys identical to English keys', () => {
    expect(keysOf(resources.hi.common).sort()).toEqual(keysOf(resources.en.common).sort());
  });

  it('switches language and persists the choice', async () => {
    await setAppLocale('hi');
    expect(i18n.language).toBe('hi');
    expect(i18n.t('nav.cases')).toBe('मामले');
    expect(await AsyncStorage.getItem(LOCALE_STORAGE_KEY)).toBe('hi');
  });

  it('ignores unsupported languages', async () => {
    await setAppLocale('xx');
    expect(i18n.language).toBe('en');
  });

  it('restores a saved language on start-up', async () => {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'hi');
    await restoreSavedLocale();
    expect(i18n.language).toBe('hi');
  });
});
