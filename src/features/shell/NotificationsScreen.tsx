/**
 * In-app notifications (Phase 14 header bell): newest first, unread marked, one tap marks one
 * read, "Mark all as read" clears the bell. Titles and bodies come translated from the server.
 */
import { Stack, router } from 'expo-router';
import { Bell, CheckCheck } from 'lucide-react-native';
import { memo, useCallback } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, EmptyState } from '@/components/ui';
import { OfflineBanner } from '@/components/ui/States';
import { useAuth } from '@/features/auth/context';
import { inboxTime } from '@/features/chat/format';
import { notificationHref } from '@/features/notifications/push';
import { QueryState } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { useNotificationActions, useNotificationInbox, type AppNotification } from './notifications';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export function NotificationsScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const inbox = useNotificationInbox();
  const { read, readAll } = useNotificationActions();
  const { hasRole } = useAuth();
  const role = hasRole('advocate') ? 'advocate' : 'client';
  const data = inbox.data;
  const items = data?.items ?? [];
  const width = { maxWidth: layout.contentMaxWidth };

  const open = useCallback(
    (item: AppNotification) => {
      if (!item.read) read.mutate(item.id);
      // The server's routing hints (type + uuids) open the item; unknown types only mark it read.
      const target = notificationHref({ ...item.link, kind: item.kind }, role);
      if (target) router.push(target);
    },
    [read, role],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('shell.notifications.title') }} />
      <OfflineBanner />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <NotificationRow item={item} first={index === 0} last={index === items.length - 1} onOpen={open} style={width} />
        )}
        ListHeaderComponent={
          data && data.unread > 0 ? (
            <View style={[styles.column, width]}>
              <Button
                title={t('shell.notifications.readAll')}
                icon={CheckCheck}
                variant="secondary"
                size="sm"
                loading={readAll.isPending}
                onPress={() => readAll.mutate()}
                testID="read-all"
              />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={[styles.column, width]}>
            {!data ? (
              <QueryState isPending={inbox.isPending} isError={inbox.isError} error={inbox.error} retrying={inbox.isFetching} onRetry={() => void inbox.refetch()} />
            ) : (
              <Card>
                <EmptyState icon={Bell} title={t('shell.notifications.emptyTitle')} description={t('shell.notifications.emptyDescription')} />
              </Card>
            )}
          </View>
        }
        refreshControl={<RefreshControl refreshing={inbox.isRefetching} onRefresh={() => void inbox.refetch()} tintColor={c.primary} colors={[c.primary]} />}
        contentContainerStyle={styles.content}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        testID={items.length > 0 ? 'notification-list' : undefined}
      />
    </SafeAreaView>
  );
}

const NotificationRow = memo(function NotificationRow({
  item,
  first,
  last,
  onOpen,
  style,
}: {
  item: AppNotification;
  first: boolean;
  last: boolean;
  onOpen: (item: AppNotification) => void;
  style: { maxWidth: number };
}) {
  const { t, i18n } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.read ? null : t('shell.notifications.unread'), item.title, item.body].filter(Boolean).join(', ')}
      onPress={() => onOpen(item)}
      style={({ pressed }) => [styles.row, style, first && styles.first, last && styles.last, !first && styles.divider, !item.read && styles.unread, pressed && styles.pressed]}
      testID={`notification-${item.id}`}
    >
      <View style={[styles.dot, item.read && styles.dotRead]} />
      <View style={styles.flex}>
        <Text weight={item.read ? 'medium' : 'semibold'}>{item.title}</Text>
        {item.body ? <Text variant="small">{item.body}</Text> : null}
        <Text variant="caption">{inboxTime(item.created_at, i18n.language, t)}</Text>
      </View>
    </Pressable>
  );
});

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { padding: tokens.space.md, flexGrow: 1 },
  column: { width: '100%', alignSelf: 'center', gap: tokens.space.md, marginBottom: tokens.space.md },
  // The rows together read as one card: side borders on every row, rounded top and bottom ends.
  row: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space.sm + 4,
    padding: tokens.space.md,
    backgroundColor: c.surface,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
  },
  first: { borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: tokens.radius.card, borderTopRightRadius: tokens.radius.card },
  last: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: tokens.radius.card, borderBottomRightRadius: tokens.radius.card },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  unread: { backgroundColor: c.primarySoft },
  pressed: { backgroundColor: c.surfaceMuted },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: tokens.space.xs + 2, backgroundColor: c.primary },
  dotRead: { backgroundColor: 'transparent' },
  flex: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
}));
