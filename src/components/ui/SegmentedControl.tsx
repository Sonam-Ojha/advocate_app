import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutRectangle, type ScrollViewInstance } from 'react-native';

import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { themedStyles } from '@/theme/themedStyles';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  testID?: string;
  /** Many or long options: the track scrolls sideways and options keep their natural width. */
  scrollable?: boolean;
}

/** Single-choice switch (e.g. "Email" / "Mobile OTP"); a radio group for screen readers. */
export function SegmentedControl<T extends string>({ label, value, options, onChange, testID, scrollable = false }: SegmentedControlProps<T>) {
  // Scrollable track: keep the selected option in view (also when a screen opens on a later option).
  const scroller = useRef<ScrollViewInstance>(null);
  const frames = useRef<Record<string, LayoutRectangle>>({});
  const track = useRef({ width: 0, offset: 0 });
  const reveal = useCallback((key: string, animated: boolean) => {
    const frame = frames.current[key];
    const { width, offset } = track.current;
    if (!frame || !width || !scroller.current) return;
    if (frame.x < offset) scroller.current.scrollTo({ x: Math.max(0, frame.x - tokens.space.xs), animated });
    else if (frame.x + frame.width > offset + width) scroller.current.scrollTo({ x: frame.x + frame.width - width + tokens.space.xs, animated });
  }, []);
  useEffect(() => {
    if (scrollable) reveal(value, true);
  }, [scrollable, value, reveal]);

  const items = options.map((option) => {
    const selected = option.value === value;
    const Icon = option.icon;
    const color = selected ? tokens.color.foreground : tokens.color.muted;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="radio"
        accessibilityLabel={option.label}
        accessibilityState={{ checked: selected, selected }}
        onPress={() => onChange(option.value)}
        onLayout={
          scrollable
            ? (event) => {
                frames.current[option.value] = event.nativeEvent.layout;
                if (option.value === value) reveal(option.value, false);
              }
            : undefined
        }
        style={[styles.option, scrollable ? styles.natural : styles.fill, selected && styles.selected]}
      >
        {Icon ? <Icon size={16} color={color} /> : null}
        <Text variant="label" weight={selected ? 'semibold' : 'medium'} style={{ color }} numberOfLines={1}>
          {option.label}
        </Text>
      </Pressable>
    );
  });
  if (scrollable) {
    return (
      <ScrollView
        ref={scroller}
        horizontal
        scrollEventThrottle={16}
        onScroll={(event) => {
          track.current.offset = event.nativeEvent.contentOffset.x;
        }}
        onLayout={(event) => {
          track.current.width = event.nativeEvent.layout.width;
          reveal(value, false);
        }}
        showsHorizontalScrollIndicator={false}
        style={styles.scroller}
        contentContainerStyle={[styles.group, styles.scrollContent]}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        testID={testID}
      >
        {items}
      </ScrollView>
    );
  }
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
      {items}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  group: {
    flexDirection: 'row',
    gap: tokens.space.xs,
    padding: tokens.space.xs,
    borderRadius: tokens.radius.control,
    backgroundColor: tokens.color.surfaceMuted,
  },
  option: {
    minHeight: tokens.layout.touchTarget - 4,
    flexDirection: 'row',
    gap: tokens.space.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokens.space.sm,
    borderRadius: tokens.radius.sm,
  },
  /** Fixed group: equal shares of the width. */
  fill: { flex: 1 },
  /**
   * Scrollable group: each option keeps its full label width (never shrinks), spare room is shared.
   * Kept apart from `fill`: react-native-web keeps a `flex` shorthand over later longhands.
   */
  natural: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  scrollContent: { flexGrow: 1 },
  scroller: { flexGrow: 0, borderRadius: tokens.radius.control },
  selected: { backgroundColor: tokens.color.surface, boxShadow: tokens.shadow.card },
}));
