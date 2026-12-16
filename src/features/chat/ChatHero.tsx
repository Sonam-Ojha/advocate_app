/**
 * Dark hero header of the chat home (phones): section tabs, round glass buttons (menu, chat
 * settings, the white "+" for a new chat / group / post), a large title with an unread summary,
 * then whatever the section puts under it (search pill, filter pills). It fades into the page.
 */
import type { LucideIcon } from 'lucide-react-native';
import { Menu, Search, Settings2, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useProfileDrawer } from '@/features/shell/ProfileDrawer';
import { hero } from '@/theme/hero';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

export interface HeroTab<T extends string> {
  value: T;
  label: string;
}

export function ChatHero<T extends string>({
  tabs,
  tab,
  onTab,
  title,
  subtitle,
  actionLabel,
  actionIcon: ActionIcon,
  onAction,
  onSettings,
  children,
}: {
  tabs?: HeroTab<T>[];
  tab?: T;
  onTab?: (value: T) => void;
  title: string;
  subtitle?: string;
  actionLabel: string;
  actionIcon: LucideIcon;
  onAction: () => void;
  onSettings?: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const drawer = useProfileDrawer();
  const background = tokens.color.background;
  return (
    <View style={[styles.hero, { paddingTop: insets.top + tokens.space.sm }]} testID="chat-hero">
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" width="100%" height="100%" accessible={false}>
        <Defs>
          <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={hero.baseDeep} />
            <Stop offset="0.55" stopColor={hero.base} />
            <Stop offset="0.86" stopColor={hero.base} />
            <Stop offset="1" stopColor={background} />
          </LinearGradient>
          <RadialGradient id="heroGlow" cx="78%" cy="18%" rx="70%" ry="45%">
            <Stop offset="0" stopColor={hero.glowSoft} stopOpacity={0.55} />
            <Stop offset="0.5" stopColor={hero.glow} stopOpacity={0.22} />
            <Stop offset="1" stopColor={hero.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroFade)" />
        <Rect x="0" y="0" width="100%" height="86%" fill="url(#heroGlow)" />
      </Svg>

      {tabs && tabs.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist" testID="chat-sections">
          {tabs.map((item) => {
            const on = item.value === tab;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: on }}
                onPress={() => onTab?.(item.value)}
                hitSlop={6}
                testID={`chat-section-${item.value}`}
              >
                <Text style={[styles.tabText, { color: on ? hero.text : hero.textFaint }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <View style={styles.toolbar}>
        <GlassButton label={t('shell.drawer.open')} onPress={drawer.open} testID="open-profile-drawer">
          <Menu size={22} color={hero.text} />
        </GlassButton>
        <View style={styles.toolbarRight}>
          {onSettings ? (
            <GlassButton label={t('chat.settings.title')} onPress={onSettings} testID="open-chat-settings">
              <Settings2 size={22} color={hero.text} />
            </GlassButton>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={onAction}
            style={({ pressed }) => [styles.round, styles.solid, pressed && styles.pressed]}
            testID="chat-hero-action"
          >
            <ActionIcon size={24} color={hero.solidForeground} />
          </Pressable>
        </View>
      </View>

      <View style={styles.titles}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1} testID="chat-hero-subtitle">
            {subtitle}
          </Text>
        ) : null}
      </View>

      {children ? <View style={styles.below}>{children}</View> : null}
    </View>
  );
}

function GlassButton({ label, onPress, testID, children }: { label: string; onPress: () => void; testID?: string; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.round, styles.glass, pressed && styles.pressed]} testID={testID}>
      {children}
    </Pressable>
  );
}

/** The frosted search pill of the hero. */
export function HeroSearch({ label, placeholder, value, onChangeText, testID }: { label: string; placeholder: string; value: string; onChangeText: (value: string) => void; testID?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.search}>
      <Search size={22} color={hero.textMuted} />
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={hero.textMuted}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        selectionColor={hero.glowSoft}
        style={styles.searchInput}
        testID={testID}
      />
      {value ? (
        <Pressable testID={`${testID}-clear`} accessibilityRole="button" accessibilityLabel={t('ux.search.clear')} onPress={() => onChangeText('')} hitSlop={8}>
          <X size={18} color={hero.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export interface HeroPill {
  key: string;
  label: string;
  count?: number;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
}

/** A row of frosted pills; the selected one is solid. Radio semantics when `radio` is set. */
export function HeroPills({ pills, label, radio, testID }: { pills: HeroPill[]; label: string; radio?: boolean; testID?: string }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.pills}
      accessibilityRole={radio ? 'radiogroup' : undefined}
      accessibilityLabel={label}
      testID={testID}
    >
      {pills.map((pill) => (
        <Pressable
          key={pill.key}
          accessibilityRole={radio ? 'radio' : 'button'}
          accessibilityLabel={pill.count ? `${pill.label} ${pill.count}` : pill.label}
          accessibilityState={radio ? { checked: Boolean(pill.selected), selected: Boolean(pill.selected) } : undefined}
          onPress={pill.onPress}
          style={({ pressed }) => [styles.pill, pill.selected ? styles.pillOn : styles.glass, pressed && styles.pressed]}
          testID={pill.testID}
        >
          <Text weight="semibold" style={{ color: pill.selected ? tokens.color.primaryForeground : hero.text }}>
            {pill.label}
          </Text>
          {pill.count ? (
            <Text weight="semibold" style={{ color: pill.selected ? tokens.color.primaryForeground : hero.glowSoft }}>
              {pill.count > 99 ? '99+' : pill.count}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.xl, gap: tokens.space.md, overflow: 'hidden' },
    tabs: { gap: tokens.space.lg, alignItems: 'baseline', paddingRight: tokens.space.md },
    tabText: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.5 },
    toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    toolbarRight: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
    glass: { backgroundColor: hero.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: hero.glassBorder },
    solid: { backgroundColor: hero.solid },
    pressed: { opacity: 0.75 },
    titles: { marginTop: tokens.space.xl, gap: tokens.space.xxs },
    title: { color: hero.text, fontSize: 48, lineHeight: 56, fontWeight: '300', letterSpacing: -1 },
    subtitle: { color: hero.textMuted, fontSize: 20, lineHeight: 26, fontWeight: '300' },
    below: { gap: tokens.space.md, marginTop: tokens.space.xs },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      minHeight: 56,
      borderRadius: 28,
      paddingHorizontal: tokens.space.md + 4,
      backgroundColor: hero.glass,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: hero.glassBorder,
    },
    searchInput: { flex: 1, color: hero.text, fontSize: tokens.fontSize.md + 1, paddingVertical: tokens.space.sm },
    pills: { gap: tokens.space.sm, paddingRight: tokens.space.md },
    pill: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2, minHeight: 44, paddingHorizontal: tokens.space.md + 4, borderRadius: 22 },
    pillOn: { backgroundColor: tokens.color.primary },
  }),
);
