/**
 * The animated splash shown once on a cold start, right after the native splash (same deep ink
 * colour, so the hand-over is seamless).
 *
 * The story is balance: on deep ink, a gold hairline seal and a pair of scales draw themselves
 * stroke by stroke; the beam arrives tilted and swings level; then the name rises in from the bottom of the
 * screen (owner request 2026-12-23).
 * The layer then lifts away and calls `onDone`. With "Reduce motion" on it shows the finished mark and only fades.
 */
import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Text } from '@/components/Text';
import { useReducedMotion } from '@/lib/reducedMotion';
import { tokens } from '@/theme/tokens';

import { useBranding } from './context';

const native = Platform.OS !== 'web';
// Animated adds `collapsable`, which react-native-svg would pass on to the DOM on the web.
function StrokePath({ collapsable: _collapsable, ...props }: ComponentProps<typeof Path> & { collapsable?: boolean }) {
  return <Path {...props} />;
}
function StrokeCircle({ collapsable: _collapsable, ...props }: ComponentProps<typeof Circle> & { collapsable?: boolean }) {
  return <Circle {...props} />;
}
const AnimatedPath = Animated.createAnimatedComponent(StrokePath);
const AnimatedCircle = Animated.createAnimatedComponent(StrokeCircle);

const GOLD = tokens.palette.gold;
const INK = tokens.palette.sidebar;
const MARK = 168;
const GLOW = 620;

/**
 * The strokes of the mark, drawn on a 160 × 160 grid. `from` / `to` is the part of the drawing
 * progress (0 → 1) during which a stroke draws; `length` is its (rounded-up) path length.
 */
const BODY = [
  { d: 'M80 40 V114', length: 74, from: 0.1, to: 0.45 },
  { d: 'M62 118 H98', length: 36, from: 0.3, to: 0.55 },
  { d: 'M54 124 H106', length: 52, from: 0.35, to: 0.6 },
] as const;
// The beam and pans hang from the pivot, which sits at the centre (80, 80) of their own layer.
const BEAM = [
  { d: 'M28 80 H132', length: 104, from: 0.45, to: 0.7 },
  { d: 'M34 80 L22 110 M34 80 L46 110', length: 66, from: 0.62, to: 0.85 },
  { d: 'M126 80 L114 110 M126 80 L138 110', length: 66, from: 0.62, to: 0.85 },
  { d: 'M16 110 Q34 126 52 110 Z', length: 80, from: 0.75, to: 1 },
  { d: 'M108 110 Q126 126 144 110 Z', length: 80, from: 0.75, to: 1 },
] as const;
/** Where the pivot of the beam is on the body's grid (the top of the pillar). */
const PIVOT_Y = 40;
const SEAL_LENGTH = Math.ceil(2 * Math.PI * 74);

export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const { appName } = useBranding();
  const reduced = useReducedMotion();

  const [draw] = useState(() => new Animated.Value(0)); // stroke drawing (JS driver: SVG props)
  const [tilt] = useState(() => new Animated.Value(1)); // 1 = beam tilted, 0 = level
  const [glow] = useState(() => new Animated.Value(0));
  const [title] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));
  // The first onDone is kept: the parent passes a new arrow on each render, which must not
  // restart the animation.
  const [finish] = useState(() => onDone);

  useEffect(() => {
    if (reduced) {
      [draw, glow, title].forEach((value) => value.setValue(1));
      tilt.setValue(0);
    }
    const ease = Easing.bezier(0.22, 1, 0.36, 1);
    const intro = reduced
      ? Animated.delay(700)
      : Animated.sequence([
          Animated.parallel([
            Animated.timing(glow, { toValue: 1, duration: 900, easing: ease, useNativeDriver: native }),
            Animated.timing(draw, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
            // The beam swings level once its pans are hung.
            Animated.sequence([
              Animated.delay(1150),
              Animated.spring(tilt, { toValue: 0, friction: 4, tension: 55, useNativeDriver: native }),
            ]),
            Animated.sequence([
              Animated.delay(1250),
              Animated.timing(title, { toValue: 1, duration: 800, easing: ease, useNativeDriver: native }),
            ]),
          ]),
          Animated.delay(550),
        ]);
    const run = Animated.sequence([
      intro,
      Animated.timing(exit, { toValue: 1, duration: 450, easing: Easing.in(Easing.cubic), useNativeDriver: native }),
    ]);
    run.start(({ finished }) => {
      if (finished) finish();
    });
    return () => run.stop();
  }, [reduced, draw, tilt, glow, title, exit, finish]);

  const dash = (length: number, from: number, to: number) => ({
    strokeDasharray: [length, length],
    strokeDashoffset: draw.interpolate({ inputRange: [from, to], outputRange: [length, 0], extrapolate: 'clamp' }),
  });
  const rise = (value: Animated.Value, distance: number) => ({
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  });

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        {
          opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
        },
      ]}
      testID="animated-splash"
      accessible
      accessibilityLabel={appName}
      pointerEvents="none"
    >
      {/* A soft round violet light behind the mark. */}
      <Animated.View style={[styles.glow, { opacity: glow }]}>
        <Svg width={GLOW} height={GLOW}>
          <Defs>
            <RadialGradient id="splash-glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={tokens.palette.primary} stopOpacity={0.55} />
              <Stop offset="0.55" stopColor={tokens.palette.primary} stopOpacity={0.12} />
              <Stop offset="1" stopColor={INK} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={GLOW} height={GLOW} fill="url(#splash-glow)" />
        </Svg>
      </Animated.View>

      <View style={styles.center}>
        <View style={styles.markBox}>
          {/* Two faint guilloche rings around the seal. */}
          <View style={styles.guilloche} />
          <View style={[styles.guilloche, styles.guillocheOuter]} />
          <Svg width={MARK} height={MARK} viewBox="0 0 160 160">
            <AnimatedCircle
              cx="80"
              cy="80"
              r="74"
              stroke={GOLD}
              strokeOpacity={0.55}
              strokeWidth={0.9}
              fill="none"
              {...dash(SEAL_LENGTH, 0, 0.75)}
            />
            <Circle cx="80" cy="80" r="68" stroke={GOLD} strokeOpacity={0.14} strokeWidth={0.6} fill="none" />
            {BODY.map((s) => (
              <AnimatedPath key={s.d} d={s.d} stroke={GOLD} strokeWidth={2.2} strokeLinecap="round" fill="none" {...dash(s.length, s.from, s.to)} />
            ))}
            <AnimatedCircle cx="80" cy="32" r="4" stroke={GOLD} strokeWidth={2} fill="none" {...dash(26, 0.4, 0.55)} />
          </Svg>
          {/* The beam layer turns about its centre, placed on the top of the pillar. */}
          <Animated.View
            style={[styles.beam, { transform: [{ rotate: tilt.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-9deg'] }) }] }]}
          >
            <Svg width={MARK} height={MARK} viewBox="0 0 160 160">
              {BEAM.map((s) => (
                <AnimatedPath
                  key={s.d}
                  d={s.d}
                  stroke={GOLD}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  {...dash(s.length, s.from, s.to)}
                />
              ))}
              <Circle cx="80" cy="80" r="2.6" fill={GOLD} />
            </Svg>
          </Animated.View>
        </View>

      </View>

      {/* The name rises in from below, near the bottom of the screen. */}
      <Animated.View style={[styles.titleBox, rise(title, 72)]}>
        <Text variant="display" weight="semibold" style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
          {appName}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 1000, elevation: 1000, backgroundColor: INK },
  // Centred on the mark, in the middle of the screen.
  glow: { position: 'absolute', left: '50%', top: '50%', width: GLOW, height: GLOW, marginLeft: -GLOW / 2, marginTop: -GLOW / 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: tokens.space.xl },
  markBox: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  guilloche: {
    position: 'absolute',
    width: MARK + 72,
    height: MARK + 72,
    borderRadius: (MARK + 72) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: tokens.palette.lavender,
    opacity: 0.07,
  },
  guillocheOuter: { width: MARK + 168, height: MARK + 168, borderRadius: (MARK + 168) / 2, opacity: 0.04 },
  // The beam layer's centre sits on the pivot: PIVOT_Y on the body's grid, in points.
  beam: { position: 'absolute', top: ((PIVOT_Y - 80) * MARK) / 160, left: 0, width: MARK, height: MARK },
  titleBox: { position: 'absolute', left: tokens.space.xl, right: tokens.space.xl, bottom: tokens.space.xxl * 2, alignItems: 'center' },
  name: { color: tokens.palette.surface, fontSize: 30, lineHeight: 38, letterSpacing: 0.2, textAlign: 'center' },
});
