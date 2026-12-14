/**
 * Top-level error boundary (Phase 19, D9): a screen that throws while rendering is reported through the crash reporter and replaced by
 * a short notice with "Try again" (which renders the app again). `CrashRouteTracker` keeps the reporter's route path current.
 */
import { usePathname } from 'expo-router';
import { RefreshCw, TriangleAlert } from 'lucide-react-native';
import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { reportCrash, setCrashRoute } from '@/lib/crashReporter';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from './Text';
import { Button } from './ui/Button';

interface State {
  failed: boolean;
}

export class CrashBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    // Only the error itself: the component stack can name screens with the user's data in their props.
    reportCrash(error);
  }

  private retry = () => this.setState({ failed: false });

  render() {
    return this.state.failed ? <CrashNotice onRetry={this.retry} /> : this.props.children;
  }
}

function CrashNotice({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.root} accessibilityRole="alert" testID="crash-notice">
      <TriangleAlert size={tokens.iconSize.lg} color={tokens.color.danger} />
      <Text variant="heading" accessibilityRole="header" style={styles.center}>
        {t('errors.genericTitle')}
      </Text>
      <Text variant="small" style={styles.center}>
        {t('errors.genericBody')}
      </Text>
      <Button title={t('errors.crashRetry')} icon={RefreshCw} onPress={onRetry} testID="crash-retry" />
    </View>
  );
}

/** Tells the crash reporter which screen is open (ids are replaced before a report is sent). */
export function CrashRouteTracker() {
  const pathname = usePathname();
  useEffect(() => {
    setCrashRoute(pathname);
  }, [pathname]);
  return null;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.space.md, padding: tokens.space.lg, backgroundColor: tokens.color.background },
    center: { textAlign: 'center' },
  }),
);
