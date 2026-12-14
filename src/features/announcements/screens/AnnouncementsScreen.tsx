/** More → Announcements (Phase 16): every live announcement meant for me that I have not hidden. */
import { Stack } from 'expo-router';
import { Megaphone } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState } from '@/components/ui';
import { QueryState } from '@/features/practice/components';

import { AnnouncementCard, useMarkSeen } from '../components';
import { useAnnouncements } from '../queries';

export function AnnouncementsScreen() {
  const { t } = useTranslation();
  const query = useAnnouncements();
  useMarkSeen(query.data);

  return (
    <Screen testID="announcements-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('announcements.title') }} />
      <Text variant="small">{t('announcements.description')}</Text>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {query.data && query.data.length === 0 ? (
        <Card>
          <EmptyState icon={Megaphone} title={t('announcements.emptyTitle')} description={t('announcements.emptyDescription')} />
        </Card>
      ) : null}
      {query.data?.map((item) => (
        <AnnouncementCard key={item.uuid} item={item} />
      ))}
    </Screen>
  );
}
