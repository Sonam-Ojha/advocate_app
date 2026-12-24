/**
 * Choosing the chat wallpaper (2026-12-24): a live preview on top, then soft colours, light patterns and a photo from
 * the gallery. Opened from Appearance (every chat) or from a chat's info (that chat, or every chat). Each tap applies
 * at once; "Default" goes back to the plain background.
 */
import { Stack, useLocalSearchParams } from 'expo-router';
import { Check, ImageIcon, RotateCcw } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, Notice, SegmentedControl, Switch } from '@/components/ui';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { useColorSchemeValue } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ChatBackground } from '../ChatBackground';
import { COLOR_SHADES, WALLPAPER_COLORS, WALLPAPER_DOODLES, WALLPAPER_SHAPES, pickWallpaperPhoto, useWallpapers, wallpaperFor, type Wallpaper, type WallpaperColor, type WallpaperPattern } from '../wallpaper';

const c = tokens.color;

export function ChatWallpaperScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const dark = useColorSchemeValue() === 'dark';
  const { chat: chatParam, name } = useLocalSearchParams<{ chat?: string; name?: string }>();
  const chat = typeof chatParam === 'string' && chatParam !== '' ? chatParam : null;
  const { saved, save } = useWallpapers();
  const [scope, setScope] = useState<'chat' | 'all'>(chat ? 'chat' : 'all');
  const key = scope === 'chat' && chat ? chat : 'all';
  // What this scope shows: a chat without its own wallpaper shows the one for every chat.
  const shown = key === 'all' ? saved.all : wallpaperFor(saved, chat);
  const own = key === 'all' ? saved.all : (saved.chats[key] ?? null);
  const color: WallpaperColor = shown?.kind === 'color' ? shown.color : 'mint';
  const pattern = shown?.kind === 'color' ? shown.pattern : null;
  const [error, setError] = useState(false);

  const apply = (value: Wallpaper | null) => {
    setError(false);
    save.mutate({ scope: key, value }, { onError: () => setError(true) });
  };
  const choosePhoto = async () => {
    const uri = await pickWallpaperPhoto().catch(() => null);
    if (uri) apply({ kind: 'photo', uri, dim: dark });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']} testID="chat-wallpaper-screen">
      <Stack.Screen options={{ title: t('chat.wallpaper.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          {chat ? (
            <SegmentedControl<'chat' | 'all'>
              label={t('chat.wallpaper.scope')}
              value={scope}
              onChange={setScope}
              options={[
                { value: 'chat', label: name ? t('chat.wallpaper.thisChatNamed', { name }) : t('chat.wallpaper.thisChat') },
                { value: 'all', label: t('chat.wallpaper.allChats') },
              ]}
              testID="wallpaper-scope"
            />
          ) : null}

          <View style={styles.preview} testID="wallpaper-preview">
            <ChatBackground wallpaper={shown} testID="wallpaper-preview-background" />
            <View style={[styles.bubble, styles.theirs]}>
              <Text variant="small">{t('chat.wallpaper.sampleTheirs')}</Text>
            </View>
            <View style={[styles.bubble, styles.mine]}>
              <Text variant="small" style={styles.onPrimary}>
                {t('chat.wallpaper.sampleMine')}
              </Text>
            </View>
          </View>

          {error ? <Notice tone="danger" message={t('chat.wallpaper.saveError')} testID="wallpaper-error" /> : null}

          <Group title={t('chat.wallpaper.colors')}>
            <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t('chat.wallpaper.colors')}>
              <Swatch label={t('chat.wallpaper.default')} selected={shown === null} onPress={() => apply(null)} testID="wallpaper-default">
                <View style={[styles.fill, { backgroundColor: c.background }]} />
              </Swatch>
              {WALLPAPER_COLORS.map((value) => (
                <Swatch
                  key={value}
                  label={t(`chat.wallpaper.color.${value}`)}
                  selected={shown?.kind === 'color' && shown.color === value}
                  onPress={() => apply({ kind: 'color', color: value, pattern })}
                  testID={`wallpaper-color-${value}`}
                >
                  <View style={[styles.fill, { backgroundColor: COLOR_SHADES[value][dark ? 'dark' : 'light'] }]} />
                </Swatch>
              ))}
            </View>
          </Group>

          <Group title={t('chat.wallpaper.doodles')}>
            <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t('chat.wallpaper.doodles')}>
              {([null, ...WALLPAPER_DOODLES] as (WallpaperPattern | null)[]).map((value) => (
                <Swatch
                  key={value ?? 'none'}
                  label={t(`chat.wallpaper.pattern.${value ?? 'none'}`)}
                  selected={shown?.kind === 'color' && pattern === value}
                  onPress={() => apply({ kind: 'color', color, pattern: value })}
                  testID={`wallpaper-pattern-${value ?? 'none'}`}
                >
                  <ChatBackground wallpaper={{ kind: 'color', color, pattern: value }} scale={0.5} testID={`pattern-sample-${value ?? 'none'}`} />
                </Swatch>
              ))}
            </View>
          </Group>

          <Group title={t('chat.wallpaper.patterns')}>
            <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t('chat.wallpaper.patterns')}>
              {(WALLPAPER_SHAPES as readonly WallpaperPattern[]).map((value) => (
                <Swatch
                  key={value}
                  label={t(`chat.wallpaper.pattern.${value}`)}
                  selected={shown?.kind === 'color' && pattern === value}
                  onPress={() => apply({ kind: 'color', color, pattern: value })}
                  testID={`wallpaper-pattern-${value}`}
                >
                  <ChatBackground wallpaper={{ kind: 'color', color, pattern: value }} testID={`pattern-sample-${value}`} />
                </Swatch>
              ))}
            </View>
          </Group>

          <Group title={t('chat.wallpaper.photo')}>
            <Button title={t('chat.wallpaper.choosePhoto')} icon={ImageIcon} variant="secondary" onPress={() => void choosePhoto()} testID="wallpaper-photo" />
            {shown?.kind === 'photo' ? (
              <View style={styles.row}>
                <Text variant="label" style={styles.flex}>
                  {t('chat.wallpaper.dim')}
                </Text>
                <Switch value={shown.dim} onValueChange={(dim) => apply({ ...shown, dim })} accessibilityLabel={t('chat.wallpaper.dim')} testID="wallpaper-dim" />
              </View>
            ) : null}
          </Group>

          {key !== 'all' && own ? (
            <Button title={t('chat.wallpaper.useAll')} icon={RotateCcw} variant="ghost" onPress={() => apply(null)} testID="wallpaper-use-all" />
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card padding="lg">
      <View style={styles.group}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </View>
    </Card>
  );
}

function Swatch({ label, selected, onPress, children, testID }: { label: string; selected: boolean; onPress: () => void; children: ReactNode; testID?: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={styles.swatchWrap} testID={testID}>
      <View style={[styles.swatch, selected && styles.swatchSelected]}>
        {children}
        {selected ? (
          <View style={styles.check}>
            <Check size={14} color={c.primaryForeground} />
          </View>
        ) : null}
      </View>
      <Text variant="caption" numberOfLines={1} style={styles.swatchLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: tokens.space.md, paddingBottom: tokens.space.xl },
    column: { width: '100%', alignSelf: 'center', gap: tokens.space.md },
    preview: {
      height: 180,
      borderRadius: tokens.radius.card,
      overflow: 'hidden',
      justifyContent: 'center',
      gap: tokens.space.sm,
      padding: tokens.space.md,
      backgroundColor: c.background,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    bubble: { maxWidth: '75%', paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.sm, borderRadius: tokens.radius.card },
    theirs: { alignSelf: 'flex-start', backgroundColor: c.surface, borderBottomLeftRadius: tokens.radius.sm },
    mine: { alignSelf: 'flex-end', backgroundColor: c.primary, borderBottomRightRadius: tokens.radius.sm },
    onPrimary: { color: c.primaryForeground },
    group: { gap: tokens.space.sm + 4 },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
    swatchWrap: { width: 64, alignItems: 'center', gap: tokens.space.xxs },
    swatch: { width: 56, height: 56, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.border },
    swatchSelected: { borderWidth: 2, borderColor: c.primary },
    fill: { flex: 1 },
    check: {
      position: 'absolute',
      right: 4,
      bottom: 4,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.primary,
    },
    swatchLabel: { textAlign: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    flex: { flex: 1 },
  }),
);
