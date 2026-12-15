/**
 * The brand backdrop of the signed-out screens and the splash: a diagonal violet gradient
 * (secondary → primary → sidebar) with a few soft light circles. It uses the fixed brand palette,
 * not the live light / dark colours, so the brand looks the same in both schemes.
 */
import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { tokens } from '@/theme/tokens';

export function BrandGradient({ style }: { style?: StyleProp<ViewStyle> }) {
  // SVG ids must not contain the colons React puts in useId().
  const id = `brand-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const p = tokens.palette;

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={p.secondary} />
            <Stop offset="0.45" stopColor={p.primary} />
            <Stop offset="1" stopColor={p.sidebar} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="400" fill={`url(#${id})`} />
        <Circle cx="370" cy="20" r="130" fill={p.surface} fillOpacity={0.09} />
        <Circle cx="370" cy="20" r="80" fill={p.surface} fillOpacity={0.06} />
        <Circle cx="10" cy="390" r="160" fill={p.surface} fillOpacity={0.06} />
        <Circle cx="320" cy="320" r="36" fill={p.surface} fillOpacity={0.08} />
        <Circle cx="70" cy="90" r="14" fill={p.surface} fillOpacity={0.12} />
      </Svg>
    </View>
  );
}
