/**
 * Loading placeholders (Phase 15): grey blocks in the shape of the content that is coming, with a
 * gentle pulse (still when "Reduce motion" is on, and in tests). Presets for cards, lists,
 * dashboards, profiles and table rows. Announced once as "Loading".
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useReducedMotion } from '@/lib/reducedMotion';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

export function SkeletonBlock({ width = '100%', height = tokens.space.sm + 4, radius = tokens.radius.sm, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.block, { width, height, borderRadius: radius }, style]} />;
}

/** Pulsing wrapper; screen readers hear one "Loading" instead of empty shapes. */
export function Skeleton({ children, label, testID = 'skeleton' }: { children: ReactNode; label?: string; testID?: string }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced || process.env.NODE_ENV === 'test') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.55, duration: tokens.motion.slow * 2, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: tokens.motion.slow * 2, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);
  return (
    <Animated.View style={[styles.wrap, { opacity }]} accessible accessibilityRole="progressbar" accessibilityLabel={label ?? t('ux.loading')} testID={testID}>
      {children}
    </Animated.View>
  );
}

export function SkeletonCard({ lines = 3, testID }: { lines?: number; testID?: string }) {
  return (
    <Skeleton testID={testID ?? 'skeleton-card'}>
      <View style={styles.card}>
        <View style={styles.row}>
          <SkeletonBlock width={tokens.iconSize.xl + 4} height={tokens.iconSize.xl + 4} radius={tokens.radius.control} />
          <View style={styles.grow}>
            <SkeletonBlock width="55%" height={tokens.space.md - 2} />
            <SkeletonBlock width="35%" />
          </View>
        </View>
        {Array.from({ length: lines }, (_, index) => (
          <SkeletonBlock key={index} width={index === lines - 1 ? '70%' : '100%'} />
        ))}
      </View>
    </Skeleton>
  );
}

export function SkeletonList({ rows = 5, avatar = true, testID }: { rows?: number; avatar?: boolean; testID?: string }) {
  return (
    <Skeleton testID={testID ?? 'skeleton-list'}>
      <View style={styles.card}>
        {Array.from({ length: rows }, (_, index) => (
          <View key={index} style={[styles.row, index > 0 && styles.divider]}>
            {avatar ? <SkeletonBlock width={tokens.iconSize.xl + 8} height={tokens.iconSize.xl + 8} radius={tokens.radius.pill} /> : null}
            <View style={styles.grow}>
              <SkeletonBlock width="60%" />
              <SkeletonBlock width="85%" height={tokens.space.sm + 2} />
            </View>
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

/** Table-like rows: label column and value columns. */
export function SkeletonRows({ rows = 6, columns = 3, testID }: { rows?: number; columns?: number; testID?: string }) {
  return (
    <Skeleton testID={testID ?? 'skeleton-rows'}>
      <View style={styles.card}>
        {Array.from({ length: rows }, (_, index) => (
          <View key={index} style={[styles.row, index > 0 && styles.divider]}>
            {Array.from({ length: columns }, (__, col) => (
              <SkeletonBlock key={col} width={col === 0 ? '40%' : `${Math.round(50 / Math.max(columns - 1, 1))}%`} />
            ))}
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

export function SkeletonProfile({ testID }: { testID?: string }) {
  return (
    <Skeleton testID={testID ?? 'skeleton-profile'}>
      <View style={[styles.card, styles.center]}>
        <SkeletonBlock width={tokens.space.xxl + tokens.space.md} height={tokens.space.xxl + tokens.space.md} radius={tokens.radius.pill} />
        <SkeletonBlock width="50%" height={tokens.space.md} />
        <SkeletonBlock width="35%" />
        <View style={styles.grow}>
          <SkeletonBlock />
          <SkeletonBlock width="80%" />
        </View>
      </View>
    </Skeleton>
  );
}

/** Greeting, a row of figures and widget cards (one column on phones, two on tablets). */
export function SkeletonDashboard({ columns = 1, testID }: { columns?: number; testID?: string }) {
  const cards = Array.from({ length: columns > 1 ? 4 : 3 }, (_, index) => index);
  return (
    <Skeleton testID={testID ?? 'skeleton-dashboard'}>
      <View style={styles.figures}>
        {[0, 1, 2].map((index) => (
          <View key={index} style={[styles.card, styles.figure]}>
            <SkeletonBlock width="60%" height={tokens.space.sm + 2} />
            <SkeletonBlock width="40%" height={tokens.space.lg} />
          </View>
        ))}
      </View>
      <View style={[styles.grid, columns > 1 && styles.gridTwo]}>
        {cards.map((index) => (
          <View key={index} style={[styles.card, columns > 1 && styles.half]}>
            <View style={styles.row}>
              <SkeletonBlock width={tokens.iconSize.xl} height={tokens.iconSize.xl} radius={tokens.radius.control} />
              <SkeletonBlock width="45%" height={tokens.space.md - 2} />
            </View>
            <SkeletonBlock />
            <SkeletonBlock width="75%" />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: tokens.space.md, width: '100%' },
    block: { backgroundColor: tokens.color.surfaceMuted },
    card: {
      gap: tokens.space.sm + 4,
      padding: tokens.space.md,
      borderRadius: tokens.radius.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, paddingVertical: tokens.space.xs },
    grow: { flex: 1, gap: tokens.space.sm },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border, paddingTop: tokens.space.sm + 4 },
    center: { alignItems: 'center' },
    figures: { flexDirection: 'row', gap: tokens.space.sm + 4 },
    figure: { flex: 1 },
    grid: { gap: tokens.space.md },
    gridTwo: { flexDirection: 'row', flexWrap: 'wrap' },
    half: { width: '48%' },
  }),
);
