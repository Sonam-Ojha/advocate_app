import { Languages } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SUPPORTED_LOCALES } from '@/config/locales';
import { accountApi } from '@/features/auth/api';
import { useAuth } from '@/features/auth/context';
import { setAppLocale } from '@/lib/i18n';
import { tokens } from '@/theme/tokens';

import { Text } from './Text';
import { themedStyles } from '@/theme/themedStyles';

/** The app's language and a setter that also saves it to the signed-in profile. */
export function useLanguageChoice(): [string, (code: string) => void] {
  const { i18n } = useTranslation();
  const { user, setUser } = useAuth();
  const change = (code: string) => {
    void setAppLocale(code);
    // Signed in: the choice is saved to the profile and follows the user to other devices.
    if (user && user.locale !== code) {
      accountApi.updateProfile({ locale: code }).then(setUser, () => undefined);
    }
  };
  return [i18n.language, change];
}

/** Segmented language picker (each option shows its native name). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const [, change] = useLanguageChoice();

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Languages size={16} color={tokens.color.muted} />
        <Text variant="label" tone="muted">
          {t('language.label')}
        </Text>
      </View>
      <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel={t('language.label')}>
        {SUPPORTED_LOCALES.map((locale) => {
          const selected = i18n.language === locale.code;
          return (
            <Pressable
              key={locale.code}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => change(locale.code)}
              style={[styles.option, selected && styles.selected]}
              testID={`locale-${locale.code}`}
            >
              <Text variant="label" weight={selected ? 'semibold' : 'medium'} tone={selected ? 'inverse' : 'default'}>
                {locale.nativeName}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { gap: tokens.space.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2 },
  segment: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    gap: tokens.space.xs,
    padding: tokens.space.xs,
    borderRadius: tokens.radius.control + 2,
    backgroundColor: tokens.color.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: tokens.color.border,
  },
  option: {
    minHeight: tokens.layout.touchTarget - 4,
    minWidth: 88,
    paddingHorizontal: tokens.space.md,
    borderRadius: tokens.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: tokens.color.primary, boxShadow: tokens.shadow.card },
}));
