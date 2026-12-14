import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { BrandMark } from '@/features/branding/BrandMark';
import { useBranding } from '@/features/branding/context';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

/**
 * Frame of the sign-in / registration / password screens (Phase 15): the brand on top, one
 * solid card holding the title and the form, the footer link below. It stays clear of the
 * keyboard (KeyboardAvoidingView on iOS; Android resizes the window) and scrolls when the
 * text is large, and the column stays readable on tablets instead of stretching.
 */
export function AuthForm({
  title,
  description,
  children,
  footer,
  testID,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
}) {
  return (
    <AuthScreen testID={testID}>
      <BrandMark showName />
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
      <PoweredBy />
    </AuthScreen>
  );
}

/** Keyboard-aware, safe-area, scrolling column shared by the signed-out screens. */
export function AuthScreen({ children, testID, wide = false }: { children: ReactNode; testID?: string; wide?: boolean }) {
  const { isTablet } = useDeviceLayout();
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scroll, { padding: isTablet ? tokens.space.xl : tokens.space.md }]}
          testID={testID}
        >
          <View style={[styles.column, wide && styles.wide]}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PoweredBy() {
  const { t } = useTranslation();
  const { companyName } = useBranding();
  return (
    <Text variant="caption" style={styles.center}>
      {t('app.poweredBy', { company: companyName })}
    </Text>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: tokens.color.background },
    scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
    // Forms stay readable on tablets instead of stretching edge to edge.
    column: { width: '100%', maxWidth: 480, gap: tokens.space.lg, paddingVertical: tokens.space.md },
    wide: { maxWidth: 960 },
    card: { gap: tokens.space.md, boxShadow: tokens.shadow.raised },
    header: { gap: tokens.space.xs },
    center: { textAlign: 'center' },
  }),
);
