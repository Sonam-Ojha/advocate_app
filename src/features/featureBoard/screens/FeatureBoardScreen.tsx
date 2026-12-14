/** More → Feature board (Phase 18, D7): what is coming soon and the requests to vote on (one vote each, taken back any time). */
import { Stack } from 'expo-router';
import { Sparkles, ThumbsUp, Vote } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, type Tone } from '@/components/ui';
import { ChoiceChips, Pager, QueryState } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';
import { apiErrorText } from '@/lib/api/errorText';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { formatMonth, useBoardVote, useFeatureBoard } from '../queries';
import type { BoardItem, BoardStatus } from '../types';

const STATUSES: BoardStatus[] = ['open', 'planned', 'in_progress', 'released'];
const TONES: Record<BoardStatus, Tone> = { open: 'primary', planned: 'accent', in_progress: 'warning', released: 'success' };

export function FeatureBoardScreen() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<BoardStatus | ''>('');
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [page, setPage] = usePage(`${status}|${sort}`);
  const query = useFeatureBoard({ status, sort, page });
  const data = query.data;

  return (
    <Screen testID="feature-board-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('featureBoard.title') }} />
      <Text variant="small">{t('featureBoard.description')}</Text>
      {data && data.coming_soon.length > 0 ? (
        <Card padding="lg" style={styles.section} testID="coming-soon">
          <Text variant="heading" accessibilityRole="header">
            {t('featureBoard.comingSoon')}
          </Text>
          <Text variant="small">{t('featureBoard.comingSoonHelp')}</Text>
          {data.coming_soon.map((item) => (
            <BoardRow key={item.uuid} item={item} compact />
          ))}
        </Card>
      ) : null}
      <ChoiceChips
        label={t('featureBoard.requests')}
        value={sort}
        options={[
          { value: 'top', label: t('featureBoard.sort.top') },
          { value: 'new', label: t('featureBoard.sort.new') },
        ]}
        onChange={setSort}
        testID="board-sort"
      />
      <ChoiceChips
        label={t('featureBoard.status.all')}
        value={status}
        options={[{ value: '' as const, label: t('featureBoard.status.all') }, ...STATUSES.map((value) => ({ value, label: t(`featureBoard.status.${value}`) }))]}
        onChange={setStatus}
        testID="board-status"
      />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={Vote} title={t('featureBoard.emptyTitle')} description={t('featureBoard.emptyDescription')} />
        </Card>
      ) : null}
      {data?.items.map((item) => (
        <Card key={item.uuid} padding="lg" style={styles.section}>
          <BoardRow item={item} />
        </Card>
      ))}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}

function BoardRow({ item, compact = false }: { item: BoardItem; compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const vote = useBoardVote();
  const pending = vote.isPending && vote.variables?.uuid === item.uuid;
  const failure = vote.variables?.uuid === item.uuid ? apiErrorText(vote.error, t, 'featureBoard', []) : null;

  return (
    <View style={styles.row} testID={`board-item-${item.uuid}`}>
      <View style={styles.badges}>
        <Badge label={t(`featureBoard.status.${item.status}`)} tone={TONES[item.status]} />
        {item.coming_soon && !compact ? <Badge label={t('featureBoard.comingSoon')} tone="accent" icon={Sparkles} /> : null}
        {item.expected ? <Text variant="caption">{t('featureBoard.expected', { date: formatMonth(item.expected, i18n.language) })}</Text> : null}
      </View>
      <Text weight="semibold">{item.title}</Text>
      {item.description && !compact ? <Text variant="small">{item.description}</Text> : null}
      <View style={styles.footer}>
        <Text variant="small" testID={`board-votes-${item.uuid}`}>
          {t('featureBoard.votes', { count: item.votes })}
        </Text>
        {item.votable ? (
          <Button
            title={item.voted ? t('featureBoard.voted') : t('featureBoard.vote')}
            size="sm"
            variant={item.voted ? 'primary' : 'secondary'}
            icon={ThumbsUp}
            loading={pending}
            accessibilityLabel={item.voted ? t('featureBoard.removeVote', { title: item.title }) : t('featureBoard.voteFor', { title: item.title })}
            onPress={() => vote.mutate({ uuid: item.uuid, vote: !item.voted })}
            testID={`board-vote-${item.uuid}`}
          />
        ) : (
          <Text variant="caption">{t('featureBoard.closed')}</Text>
        )}
      </View>
      {failure ? <Notice tone="danger" message={failure} /> : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    section: { gap: tokens.space.sm },
    row: { gap: tokens.space.xs },
    badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.xs },
    footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  }),
);
