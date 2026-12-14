/** More → Feedback → one item (Phase 16): what I wrote, its status and the team's answer. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Card, Notice } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { QueryState, Section, practiceStyles as s } from '@/features/practice/components';

import { FeedbackStatusBadge } from '../components';
import { useFeedbackItem } from '../queries';

export function FeedbackDetailScreen() {
  const { t, i18n } = useTranslation();
  const { uuid: raw } = useLocalSearchParams<{ uuid?: string }>();
  const query = useFeedbackItem(String(raw ?? ''));
  const item = query.data;

  return (
    <Screen testID="feedback-detail-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('feedback.detailTitle') }} />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {item ? (
        <>
          <Card padding="lg" style={s.gap}>
            <Text variant="heading" accessibilityRole="header">
              {item.title}
            </Text>
            <View style={s.wrapRow}>
              <FeedbackStatusBadge status={item.status} />
              <Badge label={t(`feedback.types.${item.type}`)} />
              <Badge label={t(`feedback.categories.${item.category}`)} />
            </View>
            <Text>{item.description}</Text>
            {item.created_at ? <Text variant="caption">{t('feedback.sentOn', { date: formatDateTime(item.created_at, i18n.language) })}</Text> : null}
          </Card>
          {item.is_duplicate ? <Notice message={t('feedback.duplicate')} testID="feedback-duplicate" /> : null}
          <Section title={t('feedback.response')} testID="feedback-response">
            {item.admin_response ? (
              <>
                <Text>{item.admin_response}</Text>
                {item.responded_at ? <Text variant="caption">{formatDateTime(item.responded_at, i18n.language)}</Text> : null}
              </>
            ) : (
              <Text variant="small">{t('feedback.noResponse')}</Text>
            )}
          </Section>
        </>
      ) : null}
    </Screen>
  );
}
