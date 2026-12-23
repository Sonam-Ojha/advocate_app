import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

const TRACK_W = 50;
const TRACK_H = 30;
const PAD = 3;
const THUMB = TRACK_H - PAD * 2;
const TRAVEL = TRACK_W - THUMB - PAD * 2;

type SwitchTone = 'primary' | 'danger' | 'success';

export interface SwitchProps {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Colour of the track when on (default: primary). */
  tone?: SwitchTone;
  testID?: string;
}

/**
 * The app's on/off switch: the same look on iOS, Android and web (the platform switch is tiny and pale on web).
 * A pill track that fills with the tone colour, a white thumb that slides across and shows a tick when on.
 * Same props as React Native's `Switch` (`value`, `onValueChange`, `disabled`), read as a switch by screen readers.
 */
export function Switch({ value, onValueChange, disabled = false, accessibilityLabel, tone = 'primary', testID }: SwitchProps) {
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(progress, { toValue: value ? 1 : 0, duration: tokens.motion.normal, useNativeDriver: false }).start();
  }, [progress, value]);

  const c = tokens.color;
  const on = tone === 'danger' ? c.danger : tone === 'success' ? c.success : c.primary;
  const inactive = disabled || !onValueChange;
  const trackColor = progress.interpolate({ inputRange: [0, 1], outputRange: [c.borderStrong, on] });
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: inactive }}
      aria-checked={value}
      disabled={inactive}
      hitSlop={8}
      onPress={() => onValueChange?.(!value)}
      testID={testID}
      style={({ pressed }) => [styles.hit, { opacity: inactive ? 0.45 : pressed ? 0.85 : 1 }]}
    >
      <Animated.View style={[styles.track, { backgroundColor: trackColor }]}>
        <Animated.View style={[styles.thumb, { transform: [{ translateX }] }]}>
          {value ? <Check size={14} strokeWidth={3} color={on} /> : null}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hit: { flexShrink: 0 },
    track: { width: TRACK_W, height: TRACK_H, borderRadius: tokens.radius.pill, padding: PAD, justifyContent: 'center' },
    thumb: {
      width: THUMB,
      height: THUMB,
      borderRadius: tokens.radius.pill,
      backgroundColor: tokens.palette.surface,
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: `0px 1px 3px ${tokens.palette.textPrimary}40`,
    },
  }),
);
