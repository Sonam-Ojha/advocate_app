/**
 * Full-width states shared by screens (Phase 15): an error with Retry, no permission in the
 * selected practice, a feature outside the subscription, and the offline banner.
 */
import { useNetInfo } from '@react-native-community/netinfo';
import { Link } from 'expo-router';
import { CloudOff, CreditCard, Lock, RefreshCw, TriangleAlert, WifiOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { billingRoutes } from '@/features/billing/routes';
import { ApiError } from '@/lib/api/client';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { SkeletonCard, SkeletonList, SkeletonProfile, SkeletonRows } from './Skeleton';

/** How a failed request should be shown: the server's refusal decides, never the client. */
export type LoadErrorKind = 'offline' | 'permission' | 'subscription' | 'not_found' | 'error';

export function loadErrorKind(error: unknown): LoadErrorKind {
  if (!(error instanceof ApiError)) return 'error';
  if (error.status === 0) return 'offline';
  if (error.status === 402) return 'subscription';
  if (error.status === 403) return 'permission';
  if (error.status === 404) return 'not_found';
  return 'error';
}

/** The server's own (translated) message, when it sent one worth showing. */
export function serverMessage(error: unknown): string | undefined {
  return error instanceof ApiError && error.status !== 0 && error.message ? error.message : undefined;
}

export type SkeletonPreset = 'list' | 'card' | 'detail' | 'rows' | 'form';

/** Skeleton shaped like the content that is loading. */
export function LoadingSkeleton({ preset = 'list', testID }: { preset?: SkeletonPreset; testID?: string }) {
  switch (preset) {
    case 'card':
      return <SkeletonCard testID={testID} />;
    case 'detail':
      return (
        <View style={styles.stack} testID={testID}>
          <SkeletonCard lines={2} />
          <SkeletonRows rows={4} columns={2} />
        </View>
      );
    case 'rows':
      return <SkeletonRows testID={testID} />;
    case 'form':
      return <SkeletonProfile testID={testID} />;
    default:
      return <SkeletonList testID={testID} />;
  }
}

/**
 * What a screen shows instead of its data while a query loads or after it failed: a skeleton,
 * or the state that matches the server's answer (403 permission, 402 subscription, offline,
 * not found, anything else with Retry). Null once there is nothing to say.
 */
export function LoadState({
  isPending,
  isError,
  error,
  onRetry,
  retrying,
  skeleton = 'list',
  loadingTestID = 'query-loading',
  errorTestID = 'query-error',
}: {
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  skeleton?: SkeletonPreset;
  loadingTestID?: string;
  errorTestID?: string;
}) {
  const { t } = useTranslation();
  if (isPending) {
    return (
      <View testID={loadingTestID}>
        <LoadingSkeleton preset={skeleton} />
      </View>
    );
  }
  if (!isError) return null;
  const kind = loadErrorKind(error);
  const message = serverMessage(error);
  if (kind === 'permission') {
    return (
      <Card>
        <PermissionDenied message={message} testID={errorTestID} />
      </Card>
    );
  }
  if (kind === 'subscription') {
    return (
      <Card>
        <SubscriptionRestricted message={message} testID={errorTestID} />
      </Card>
    );
  }
  return (
    <Card>
      <ErrorState
        offline={kind === 'offline'}
        title={kind === 'not_found' ? t('ux.error.notFoundTitle') : undefined}
        message={kind === 'offline' ? undefined : message}
        onRetry={kind === 'not_found' ? undefined : onRetry}
        retrying={retrying}
        testID={errorTestID}
      />
    </Card>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
  retrying = false,
  offline = false,
  testID = 'error-state',
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
  /** The request failed because the device is offline. */
  offline?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="alert" testID={testID}>
      <EmptyState
        icon={offline ? CloudOff : TriangleAlert}
        tone="danger"
        title={title ?? (offline ? t('ux.error.offlineTitle') : t('ux.error.title'))}
        description={message ?? (offline ? t('ux.error.offlineBody') : t('ux.error.body'))}
        action={onRetry ? <Button title={t('ux.error.retry')} variant="secondary" icon={RefreshCw} loading={retrying} onPress={onRetry} testID={`${testID}-retry`} /> : undefined}
      />
    </View>
  );
}

/** The member's role in the selected practice does not allow this screen (the server decides). */
export function PermissionDenied({ message, testID = 'permission-denied' }: { message?: string; testID?: string }) {
  const { t } = useTranslation();
  return (
    <View testID={testID}>
      <EmptyState icon={Lock} tone="warning" title={t('ux.permission.title')} description={message ?? t('ux.permission.body')} />
    </View>
  );
}

/** The feature is not part of the advocate's plan, or the account is read-only (Phase 11). */
export function SubscriptionRestricted({ message, testID = 'subscription-restricted' }: { message?: string; testID?: string }) {
  const { t } = useTranslation();
  return (
    <View testID={testID}>
      <EmptyState
        icon={CreditCard}
        tone="accent"
        title={t('ux.subscription.title')}
        description={message ?? t('ux.subscription.body')}
        action={
          <Link href={billingRoutes.home} asChild>
            <Button title={t('ux.subscription.open')} variant="primary" testID={`${testID}-open`} />
          </Link>
        }
      />
    </View>
  );
}

/** A slim bar while the device has no connection (NetInfo). Cached screens stay readable. */
export function OfflineBanner({ testID = 'offline-banner' }: { testID?: string }) {
  const { t } = useTranslation();
  const net = useNetInfo();
  if (net.isConnected !== false) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite" testID={testID}>
      <WifiOff size={tokens.iconSize.sm} color={tokens.color.warningStrong} />
      <Text variant="small" tone="warning" style={styles.flex}>
        {t('ux.offline')}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      paddingHorizontal: tokens.space.md,
      paddingVertical: tokens.space.sm,
      backgroundColor: tokens.color.warningSoft,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: tokens.color.border,
    },
    flex: { flex: 1, minWidth: 0 },
    stack: { gap: tokens.space.md },
  }),
);
