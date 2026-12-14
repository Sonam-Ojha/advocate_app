/**
 * Appearance (Phase 14 text size; Phase 15, D1): theme (system / light / dark), text size and
 * language, applied at once, remembered on this device and saved to the account.
 */
import { Stack } from 'expo-router';
import { Moon, Sun, SunMoon } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { Section } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { useTheme } from '@/theme/ThemeProvider';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { FontSizeChooser, ThemeChooser } from './ProfileDrawer';

export function DisplaySettingsScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const { scheme, preference } = useTheme();
  const SchemeIcon = preference === 'system' ? SunMoon : scheme === 'dark' ? Moon : Sun;
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('shell.display.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          <Section title={t('theme.label')} description={t('theme.hint')} testID="appearance-theme">
            <ThemeChooser testID="display-theme" />
            <View style={styles.now}>
              <SchemeIcon size={tokens.iconSize.sm + 2} color={tokens.color.muted} />
              <Text variant="small" testID="display-theme-now">
                {t('theme.now', { scheme: t(`theme.options.${scheme}`) })}
              </Text>
            </View>
          </Section>
          <Section title={t('shell.display.fontSize')} description={t('shell.display.hint')} testID="display-settings">
            <FontSizeChooser testID="display-font-size" />
          </Section>
          <Section title={t('language.label')} description={t('theme.languageHint')} testID="appearance-language">
            <LanguageSwitcher />
          </Section>
          <Card style={styles.gap} testID="display-preview">
            <Text variant="label">{t('shell.display.preview')}</Text>
            <Text variant="heading">{t('shell.display.previewHeading')}</Text>
            <Text>{t('shell.display.previewBody')}</Text>
            <Text variant="small">{t('shell.display.previewSmall')}</Text>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: tokens.color.background },
    content: { padding: tokens.space.md, alignItems: 'center' },
    column: { width: '100%', gap: tokens.space.md },
    gap: { gap: tokens.space.sm },
    now: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2 },
  }),
);
