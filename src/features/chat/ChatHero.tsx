/**
 * Top of the chat home (phones), under the app's standard header (title, the "+" action, search and the bell;
 * 2026-12-22): section tabs with an underline, then whatever the section puts under it (search field, filter chips).
 */
import { Search, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

const c = tokens.color;

export interface HeroTab<T extends string> {
  value: T;
  label: string;
}

export function ChatHero<T extends string>({
  tabs,
  tab,
  onTab,
  children,
}: {
  tabs?: HeroTab<T>[];
  tab?: T;
  onTab?: (value: T) => void;
  children?: ReactNode;
}) {
  return (
    <View style={styles.hero} testID="chat-hero">
      {tabs && tabs.length > 1 ? (
        <View style={styles.tabs} accessibilityRole="tablist" testID="chat-sections">
          {tabs.map((item) => {
            const on = item.value === tab;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: on }}
                onPress={() => onTab?.(item.value)}
                style={styles.tab}
                testID={`chat-section-${item.value}`}
              >
                <Text weight="semibold" style={{ color: on ? c.primary : c.muted }}>
                  {item.label}
                </Text>
                <View style={[styles.underline, on && styles.underlineOn]} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {children ? <View style={styles.below}>{children}</View> : null}
    </View>
  );
}

/** The rounded grey search field of the header. */
export function HeroSearch({ label, placeholder, value, onChangeText, testID }: { label: string; placeholder: string; value: string; onChangeText: (value: string) => void; testID?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.search}>
      <Search size={20} color={c.muted} />
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        selectionColor={c.primary}
        style={styles.searchInput}
        testID={testID}
      />
      {value ? (
        <Pressable testID={`${testID}-clear`} accessibilityRole="button" accessibilityLabel={t('ux.search.clear')} onPress={() => onChangeText('')} hitSlop={8}>
          <X size={18} color={c.muted} />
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

/** A row of small chips; the selected one is tinted. Radio semantics when `radio` is set. */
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
          style={({ pressed }) => [styles.pill, pill.selected && styles.pillOn, pressed && styles.pressed]}
          testID={pill.testID}
        >
          <Text variant="label" weight="semibold" style={{ color: pill.selected ? c.primary : c.mutedStrong }}>
            {pill.label}
          </Text>
          {pill.count ? (
            <Text variant="caption" weight="semibold" style={{ color: pill.selected ? c.primary : c.muted }}>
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
    hero: { backgroundColor: c.surface, paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.sm + 4, gap: tokens.space.sm + 4 },
    pressed: { opacity: 0.7 },
    tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, marginHorizontal: -tokens.space.md },
    tab: { flex: 1, alignItems: 'center', paddingTop: tokens.space.sm, gap: tokens.space.sm },
    underline: { alignSelf: 'stretch', marginHorizontal: tokens.space.md, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
    underlineOn: { backgroundColor: c.primary },
    below: { gap: tokens.space.sm + 4 },
    search: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: 44, borderRadius: tokens.radius.pill, paddingHorizontal: tokens.space.md, backgroundColor: c.surfaceMuted },
    searchInput: { flex: 1, color: c.foreground, fontSize: tokens.fontSize.md, paddingVertical: tokens.space.sm },
    pills: { gap: tokens.space.sm, paddingRight: tokens.space.md },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.xs + 2,
      minHeight: 34,
      paddingHorizontal: tokens.space.sm + 6,
      borderRadius: tokens.radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    pillOn: { backgroundColor: c.primarySoft },
  }),
);
