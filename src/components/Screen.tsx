import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/ui/States';
import { SubscriptionBanner } from '@/features/billing/components';
import { UpdateBanner } from '@/features/platform/PlatformGate';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Standard screen container: safe areas, scrolling, background token and a
 * centred content column whose width and padding adapt to phone vs tablet.
 * Pass `onRefresh` (and `refreshing`) to enable pull-to-refresh.
 * Advocates see the subscription banner (Phase 11: read-only mode, grace
 * period, approaching expiry) above the content of every screen. Without a
 * connection the offline banner (Phase 15) says that what is shown may be
 * out of date and that changes need a connection.
 */
export function Screen({
  children,
  testID,
  refreshing = false,
  onRefresh,
  subscriptionBanner = true,
  onScroll,
}: {
  children: ReactNode;
  testID?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** False on the subscription screens themselves, which already say all of it. */
  subscriptionBanner?: boolean;
  /** Scroll position updates (e.g. to shrink a floating button while scrolling down). */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
  const { contentMaxWidth, isTablet } = useDeviceLayout();

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <OfflineBanner />
      <UpdateBanner />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onScroll={onScroll}
        scrollEventThrottle={onScroll ? 16 : undefined}
        contentContainerStyle={[styles.scroll, { padding: isTablet ? tokens.space.lg : tokens.space.md }]}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.color.primary} colors={[tokens.color.primary]} />
          ) : undefined
        }
        testID={testID}
      >
        <View style={[styles.column, { maxWidth: contentMaxWidth }]}>
          {subscriptionBanner ? <SubscriptionBanner /> : null}
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.color.background },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
}));
