/**
 * Appearance (Phase 14 text size; Phase 15, D1): theme (system / light / dark), text size and
 * language, applied at once, remembered on this device and saved to the account.
 *
 * Three short cards, each a row of picture tiles: a mini screen per theme, "Aa" at each text size and the language
 * names. No extra explanations: every choice shows its effect straight away.
 */
import { Stack, router } from 'expo-router';
import { Check, Languages, MessageSquareText, Palette, Type, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useLanguageChoice } from '@/components/LanguageSwitcher';
import { Text } from '@/components/Text';
import { Button, Card, IconTile } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { ChatBackground } from '@/features/chat/ChatBackground';
import { chatRoutes } from '@/features/chat/routes';
import { useWallpapers } from '@/features/chat/wallpaper';
import { SUPPORTED_LOCALES } from '@/config/locales';
import { useFontSizeChoice, useThemeChoice } from '@/features/preferences/appearance';
import { FONT_SIZES } from '@/lib/fontScale';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { THEME_PREFERENCES, type ThemePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';
import { palettes, tokens } from '@/theme/tokens';

/** "Aa" sample size per text size choice. */
const SAMPLE_SIZE: Record<(typeof FONT_SIZES)[number], number> = { small: 14, default: 17, large: 20, xlarge: 24 };

export function DisplaySettingsScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const [theme, setTheme] = useThemeChoice();
  const [size, setSize] = useFontSizeChoice();
  const [language, setLanguage] = useLanguageChoice();
  const { hasRole } = useAuth();
  const { saved: wallpapers } = useWallpapers();
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('shell.display.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          <Group icon={Palette} title={t('theme.label')} testID="appearance-theme">
            <Tiles label={t('theme.label')} testID="display-theme">
              {THEME_PREFERENCES.map((value) => (
                <Tile key={value} label={t(`theme.options.${value}`)} selected={theme === value} onPress={() => setTheme(value)}>
                  <ThemeSample preference={value} />
                </Tile>
              ))}
            </Tiles>
          </Group>

          <Group icon={Type} title={t('shell.display.fontSize')} testID="display-settings">
            <Tiles label={t('shell.display.fontSize')} testID="display-font-size">
              {FONT_SIZES.map((value) => (
                <Tile key={value} label={t(`shell.display.sizes.${value}`)} selected={size === value} onPress={() => setSize(value)}>
                  <View style={styles.sample}>
                    <Text weight="bold" style={{ fontSize: SAMPLE_SIZE[value], lineHeight: SAMPLE_SIZE[value] + 6, color: size === value ? tokens.color.primary : tokens.color.foreground }} allowFontScaling={false}>
                      Aa
                    </Text>
                  </View>
                </Tile>
              ))}
            </Tiles>
          </Group>

          <Group icon={MessageSquareText} title={t('chat.wallpaper.title')} testID="appearance-wallpaper">
            <View style={styles.wallpaperRow}>
              <View style={styles.wallpaperSample}>
                <ChatBackground wallpaper={wallpapers.all} testID="appearance-wallpaper-sample" />
              </View>
              <Button
                title={t('chat.wallpaper.change')}
                variant="secondary"
                onPress={() => router.push(chatRoutes(hasRole('advocate') ? 'advocate' : 'client').wallpaper())}
                testID="open-chat-wallpaper"
              />
            </View>
          </Group>

          <Group icon={Languages} title={t('language.label')} testID="appearance-language">
            <Tiles label={t('language.label')}>
              {SUPPORTED_LOCALES.map((locale) => (
                <Tile key={locale.code} label={locale.nativeName} hideLabel selected={language === locale.code} onPress={() => setLanguage(locale.code)} testID={`locale-${locale.code}`}>
                  <View style={styles.sample}>
                    <Text variant="heading" weight="bold" style={language === locale.code ? styles.selectedText : undefined}>
                      {locale.nativeName}
                    </Text>
                  </View>
                </Tile>
              ))}
            </Tiles>
          </Group>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Group({ icon, title, children, testID }: { icon: LucideIcon; title: string; children: ReactNode; testID?: string }) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.group}>
        <View style={styles.groupHead}>
          <IconTile icon={icon} size="sm" />
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
        </View>
        {children}
      </View>
    </Card>
  );
}

function Tiles({ label, children, testID }: { label: string; children: ReactNode; testID?: string }) {
  return (
    <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
      {children}
    </View>
  );
}

function Tile({
  label,
  selected,
  onPress,
  children,
  hideLabel = false,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  children: ReactNode;
  /** The picture already says it (e.g. a language's own name): the caption is left out, the label still read aloud. */
  hideLabel?: boolean;
  testID?: string;
}) {
  const c = tokens.color;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, selected }}
      aria-checked={selected}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.tile, selected && styles.tileSelected, pressed && !selected && { backgroundColor: c.surfaceMuted }]}
    >
      {children}
      {hideLabel ? null : (
        <Text variant="caption" weight={selected ? 'semibold' : 'medium'} numberOfLines={1} style={[styles.tileLabel, selected && styles.selectedText]}>
          {label}
        </Text>
      )}
      {selected ? (
        <View style={styles.tick}>
          <Check size={11} strokeWidth={3} color={c.primaryForeground} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** A tiny screen in the theme's colours ("Same as device": half light, half dark). */
function ThemeSample({ preference }: { preference: ThemePreference }) {
  const halves = preference === 'system' ? [palettes.light, palettes.dark] : [preference === 'dark' ? palettes.dark : palettes.light];
  return (
    <View style={styles.screen}>
      {halves.map((p, index) => (
        <View key={index} style={[styles.screenHalf, { backgroundColor: p.background }]}>
          <View style={[styles.screenCard, { backgroundColor: p.surface, borderColor: p.border }]}>
            <View style={[styles.screenDot, { backgroundColor: p.primary }]} />
            <View style={[styles.screenLine, { backgroundColor: p.borderStrong }]} />
            <View style={[styles.screenLine, styles.screenLineShort, { backgroundColor: p.border }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => {
  const c = tokens.color;
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: tokens.space.md, alignItems: 'center' },
    column: { width: '100%', gap: tokens.space.md },
    group: { gap: tokens.space.md },
    groupHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    wallpaperRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
    wallpaperSample: {
      width: 56,
      height: 56,
      borderRadius: 16,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.background,
    },
    tile: {
      flexGrow: 1,
      flexBasis: 0,
      minWidth: 64,
      alignItems: 'center',
      gap: tokens.space.xs + 2,
      padding: tokens.space.sm,
      borderRadius: tokens.radius.card - 4,
      borderWidth: 1.5,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    tileSelected: { borderColor: c.primary, backgroundColor: c.primarySoft },
    tileLabel: { color: c.foreground, textAlign: 'center' },
    selectedText: { color: c.primary },
    tick: {
      position: 'absolute',
      top: -6,
      right: -6,
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.primary,
    },
    sample: { height: 44, alignItems: 'center', justifyContent: 'center' },
    screen: {
      width: '100%',
      height: 54,
      flexDirection: 'row',
      borderRadius: tokens.radius.control,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: c.border,
    },
    screenHalf: { flex: 1, padding: 6, justifyContent: 'center' },
    screenCard: { borderRadius: 5, borderWidth: 1, padding: 5, gap: 3 },
    screenDot: { width: 8, height: 8, borderRadius: 4 },
    screenLine: { height: 3, borderRadius: 2, width: '100%' },
    screenLineShort: { width: '60%' },
  });
});
