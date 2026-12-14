/**
 * Community feed (Phase 14): shown as the Community section of the advocate chat home (which
 * scrolls and pulls to refresh). Category chips, kind, sort, scope, search and pages.
 */
import { router } from 'expo-router';
import { Newspaper, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, EmptyState, TextField } from '@/components/ui';
import { SkeletonRows } from '@/features/chat/components';
import { ChoiceChips, Pager, QueryState } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { tokens } from '@/theme/tokens';

import { PostCard } from '../components';
import { useCommunityOverview, useFeed } from '../queries';
import { communityRoutes } from '../routes';
import { FEED_SCOPES, FEED_SORTS, POST_KINDS, type FeedScope, type FeedSort, type PostKind } from '../types';
import { themedStyles } from '@/theme/themedStyles';

export function CommunityFeed() {
  const { t } = useTranslation();
  const overview = useCommunityOverview();
  const [category, setCategory] = useState('');
  const [kind, setKind] = useState<PostKind | 'all'>('all');
  const [scope, setScope] = useState<FeedScope>('all');
  const [sort, setSort] = useState<FeedSort>('latest');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const [page, setPage] = usePage(`${category}|${kind}|${scope}|${sort}|${q}`);
  const feed = useFeed({ category, kind, scope, sort, q, page });
  const categories = overview.data?.categories ?? [];
  const filtered = category !== '' || kind !== 'all' || scope !== 'all' || q !== '';

  return (
    <View style={styles.gap} testID="community-feed">
      <TextField label={t('community.search')} placeholder={t('community.searchPlaceholder')} value={search} onChangeText={setSearch} returnKeyType="search" testID="community-search" />
      <ChoiceChips<FeedScope>
        label={t('community.scope.label')}
        value={scope}
        onChange={setScope}
        options={FEED_SCOPES.map((value) => ({ value, label: t(`community.scope.${value}`) }))}
        testID="community-scope"
      />
      {categories.length > 0 ? (
        <ChoiceChips<string>
          label={t('community.category')}
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: t('community.allCategories') }, ...categories.map((item) => ({ value: item.slug, label: item.name }))]}
          testID="community-categories"
        />
      ) : null}
      <ChoiceChips<PostKind | 'all'>
        label={t('community.kind')}
        value={kind}
        onChange={setKind}
        options={[{ value: 'all', label: t('community.allKinds') }, ...POST_KINDS.map((value) => ({ value, label: t(`community.kinds.${value}`) }))]}
        testID="community-kinds"
      />
      <ChoiceChips<FeedSort>
        label={t('community.sort.label')}
        value={sort}
        onChange={setSort}
        options={FEED_SORTS.map((value) => ({ value, label: t(`community.sort.${value}`) }))}
        testID="community-sort"
      />

      {feed.isPending && !feed.data ? (
        <Card padding="none">
          <SkeletonRows count={3} testID="community-skeleton" />
        </Card>
      ) : null}
      {feed.isError && !feed.data ? <QueryState isPending={false} isError error={feed.error} retrying={feed.isFetching} onRetry={() => void feed.refetch()} /> : null}
      {feed.data && feed.data.items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState icon={SearchX} title={t('community.empty.filteredTitle')} description={t('community.empty.filteredDescription')} />
          ) : (
            <EmptyState icon={Newspaper} title={t('community.empty.title')} description={t('community.empty.description')} />
          )}
        </Card>
      ) : null}
      {feed.data?.items.map((post) => (
        <PostCard key={post.uuid} post={post} onPress={() => router.push(communityRoutes.post(post.uuid))} />
      ))}
      {feed.data ? <Pager pagination={feed.data.pagination} onChange={setPage} /> : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  gap: { gap: tokens.space.sm + 4, width: '100%' },
}));
