import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { BrandGradient } from '@/features/branding/BrandGradient';
import { BrandMark } from '@/features/branding/BrandMark';
import { useBranding } from '@/features/branding/context';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

/**
 * Frame of the sign-in / registration / password screens: the brand on a curved violet header,
 * one solid card holding the title and the form that overlaps the header, the footer link below.
 * It stays clear of the keyboard (KeyboardAvoidingView on iOS; Android resizes the window) and
 * scrolls when the text is large, and the column stays readable on tablets instead of stretching.
 */
export function AuthForm({
  title,
  description,
  children,
  footer,
  testID,
  plain = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
  /** Full screen on the plain background: no brand header, no card and no Back button (a step after sign-up). */
  plain?: boolean;
}) {
  const { appName } = useBranding();
  if (plain) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar style="dark" />
        <AuthScreen testID={testID}>
          <SafeAreaView edges={['top']} style={styles.plain}>
            <View style={styles.header}>
              <Text variant="display" weight="bold" accessibilityRole="header">
                {title}
              </Text>
              {description ? <Text variant="muted">{description}</Text> : null}
            </View>
            {children}
            {footer}
          </SafeAreaView>
        </AuthScreen>
      </>
    );
  }
  return (
    <AuthScreen
      testID={testID}
      hero={
        <View style={styles.formHero} testID="brand-mark">
          <BrandMark size="lg" onBrand testID="brand-tile" />
          <Text variant="title" weight="bold" style={styles.heroName}>
            {appName}
          </Text>
        </View>
      }
    >
      <Card padding="lg" style={styles.card}>
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {description ? <Text variant="small">{description}</Text> : null}
        </View>
        {children}
      </Card>
      {footer}
    </AuthScreen>
  );
}

/**
 * Keyboard-aware, safe-area, scrolling column shared by the signed-out screens. With `hero` the
 * page opens on the brand gradient (curved at the bottom) and the content rises over its edge.
 */
export function AuthScreen({
  children,
  hero,
  heroStyle,
  testID,
  wide = false,
}: {
  children: ReactNode;
  hero?: ReactNode;
  heroStyle?: StyleProp<ViewStyle>;
  testID?: string;
  wide?: boolean;
}) {
  const { isTablet } = useDeviceLayout();
  const gutter = isTablet ? tokens.space.xl : tokens.space.md;

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, !hero && styles.centered]} testID={testID}>
          {hero ? (
            <View style={[styles.hero, heroStyle]}>
              <BrandGradient />
              <SafeAreaView edges={['top', 'left', 'right']} style={[styles.heroInner, { paddingHorizontal: gutter }]}>
                <View style={[styles.column, wide && styles.wide]}>{hero}</View>
              </SafeAreaView>
            </View>
          ) : null}
          <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.body, { paddingHorizontal: gutter }]}>
            <View style={[styles.column, styles.content, wide && styles.wide, hero ? styles.overlap : null]}>{children}</View>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** How far the content rises over the bottom of the hero. */
const OVERLAP = 56;

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: tokens.color.background },
    flex: { flex: 1 },
    scroll: { flexGrow: 1 },
    centered: { justifyContent: 'center' },
    hero: {
      overflow: 'hidden',
      borderBottomLeftRadius: 36,
      borderBottomRightRadius: 36,
      backgroundColor: tokens.palette.primary,
    },
    // Room at the top for the transparent header's Back button, and at the bottom for the overlap.
    heroInner: { alignItems: 'center', paddingTop: tokens.space.xxl + tokens.space.sm, paddingBottom: OVERLAP + tokens.space.xl },
    body: { flexGrow: 1, alignItems: 'center' },
    // Forms stay readable on tablets instead of stretching edge to edge.
    column: { width: '100%', maxWidth: 480 },
    content: { gap: tokens.space.lg, paddingVertical: tokens.space.md },
    wide: { maxWidth: 960 },
    overlap: { marginTop: -OVERLAP, paddingTop: 0 },
    formHero: { alignItems: 'center', gap: tokens.space.xs, paddingTop: tokens.space.md },
    heroName: { color: tokens.palette.surface, textAlign: 'center', marginTop: tokens.space.sm },
    card: { gap: tokens.space.md, boxShadow: `0px 18px 40px ${tokens.palette.primary}24`, borderRadius: 24 },
    header: { gap: tokens.space.xs },
    plain: { flexGrow: 1, gap: tokens.space.lg, paddingTop: tokens.space.lg },
  }),
);
