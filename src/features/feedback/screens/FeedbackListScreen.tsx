/** More → Feedback (Phase 16): what I sent (problems, ideas, improvements) with its status and the team's answer. */
import { Link, Stack } from 'expo-router';
import { Lightbulb, MessageSquareReply, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { formatDateTime } from '@/features/dashboard/format';
import { LinkRow, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';
import { roleOf } from '@/features/shell/routes';
import { tokens } from '@/theme/tokens';

import { FeedbackStatusBadge } from '../components';
import { useFeedbackList } from '../queries';
import { feedbackRoutes } from '../routes';

export function FeedbackListScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const role = roleOf(user);
  const [page, setPage] = usePage('feedback');
  const query = useFeedbackList(page);
  const data = query.data;
  if (!role) return null;
  const routes = feedbackRoutes(role);

  return (
    <Screen testID="feedback-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('feedback.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('feedback.description')}</Text>
        <Link href={routes.new} asChild>
          <Button title={t('feedback.new')} icon={Plus} testID="new-feedback" />
        </Link>
      </View>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={Lightbulb} title={t('feedback.emptyTitle')} description={t('feedback.emptyDescription')} />
        </Card>
      ) : null}
      {data && data.items.length > 0 ? (
        <>
          <Card padding="none" style={s.listCard} testID="feedback-list">
            {data.items.map((item, index) => (
              <LinkRow key={item.uuid} href={routes.item(item.uuid)} first={index === 0} label={item.title} testID={`feedback-row-${item.uuid}`}>
                <View style={s.between}>
                  <Text weight="semibold" style={s.flex} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <FeedbackStatusBadge status={item.status} />
                </View>
                <Text variant="small" numberOfLines={1}>
                  {[t(`feedback.types.${item.type}`), t(`feedback.categories.${item.category}`)].join(' · ')}
                </Text>
                <View style={s.wrapRow}>
                  {item.admin_response ? <MessageSquareReply size={tokens.iconSize.sm} color={tokens.color.primary} /> : null}
                  <Text variant="caption">
                    {[item.admin_response ? t('feedback.answered') : null, item.created_at ? formatDateTime(item.created_at, i18n.language) : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </LinkRow>
            ))}
          </Card>
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
    </Screen>
  );
}
