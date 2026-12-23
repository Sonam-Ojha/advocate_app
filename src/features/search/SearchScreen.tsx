/**
 * Universal search (Phase 15, D5). One screen above the role areas: a debounced search field,
 * category chips, grouped results (up to five per type) or one type page by page, matches
 * highlighted as text, and the recent searches kept on this device.
 */
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { formatDate } from '@/features/practice/format';
import { formatTime } from '@/lib/dates';
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  ChevronRight,
  Clock,
  FileText,
  Library,
  ListChecks,
  MessagesSquare,
  Newspaper,
  NotebookPen,
  Search as SearchIcon,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, EmptyState, ErrorState, IconTile, SearchBar, SkeletonList } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { ChoiceChips } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { roleOf } from '@/features/shell/routes';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { highlightParts } from './highlight';
import { searchHref } from './links';
import { useSearchOverview, useSearchType } from './queries';
import { useRecentSearches } from './recent';
import { ADVOCATE_SEARCH_TYPES, CLIENT_SEARCH_TYPES, MAX_QUERY, MIN_QUERY, type SearchItem, type SearchType } from './types';

const ICONS: Record<SearchType, LucideIcon> = {
  cases: Briefcase,
  clients: Users,
  hearings: CalendarClock,
  tasks: ListChecks,
  documents: FileText,
  notes: NotebookPen,
  chats: MessagesSquare,
  groups: UsersRound,
  posts: Newspaper,
  library: Library,
};

type Category = 'all' | SearchType;

/** The title with the typed words highlighted (text nodes only). */
export function Highlighted({ text, query, variant = 'body' }: { text: string; query: string; variant?: 'body' | 'small' }) {
  const parts = highlightParts(text, query);
  return (
    <Text variant={variant} numberOfLines={2}>
      {parts.map((part, index) =>
        part.match ? (
          <Text key={index} variant={variant} weight="semibold" style={styles.mark} testID="search-highlight">
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}

/**
 * The subtitle shown for a result. Hearings carry a practice-timezone calendar date (and time) from the server,
 * formatted here in the UI language like every other hearing date; other types show the server's subtitle.
 */
export function resultSubtitle(item: SearchItem, language: string | undefined): string | null {
  const date = typeof item.meta?.date === 'string' ? item.meta.date : null;
  if (item.type === 'hearings' && date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const time = typeof item.meta?.time === 'string' && item.meta.time ? formatTime(item.meta.time, language) : '';
    return time ? `${formatDate(date, language)} · ${time}` : formatDate(date, language);
  }
  return item.subtitle || null;
}

const ResultRow = memo(function ResultRow({ item, query, onOpen }: { item: SearchItem; query: string; onOpen: (item: SearchItem) => void }) {
  const { t, i18n } = useTranslation();
  const subtitle = resultSubtitle(item, i18n.resolvedLanguage);
  const Icon = ICONS[item.type] ?? SearchIcon;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${t(`search.types.${item.type}`, { defaultValue: item.type })}: ${item.title}${subtitle ? `, ${subtitle}` : ''}`}
      onPress={() => onOpen(item)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`search-result-${item.type}-${item.uuid}`}
    >
      <IconTile icon={Icon} size="sm" />
      <View style={styles.rowText}>
        <Highlighted text={item.title} query={query} />
        {subtitle ? <Highlighted text={subtitle} query={query} variant="small" /> : null}
      </View>
      <ChevronRight size={tokens.iconSize.md} color={tokens.color.muted} />
    </Pressable>
  );
});

export function SearchScreen() {
  const { t } = useTranslation();
  const { user, status } = useAuth();
  const role = roleOf(user);
  const layout = useDeviceLayout();
  // `?q=` starts a search (links from elsewhere and the website's search URLs).
  const params = useLocalSearchParams<{ q?: string | string[] }>();
  const initialQuery = Array.isArray(params.q) ? (params.q[0] ?? '') : (params.q ?? '');
  const [input, setInput] = useState(() => initialQuery.slice(0, MAX_QUERY));
  const [category, setCategory] = useState<Category>('all');
  const query = useDebouncedValue(input.trim().slice(0, MAX_QUERY), 350);
  const recent = useRecentSearches(user?.uuid ?? null);
  const types = role === 'client' ? CLIENT_SEARCH_TYPES : ADVOCATE_SEARCH_TYPES;
  const ready = query.length >= MIN_QUERY;

  const overview = useSearchOverview(query, category === 'all' && role !== null);
  const typed = useSearchType(query, category === 'all' || role === null ? null : category);

  const open = useCallback(
    (item: SearchItem) => {
      if (!role) return;
      const href = searchHref(item, role);
      recent.add(query);
      if (href) router.push(href);
    },
    [role, recent, query],
  );

  const typedItems = useMemo(() => typed.data?.pages.flatMap((page) => page.items) ?? [], [typed.data]);
  const typedTotal = typed.data?.pages[0]?.pagination.total ?? 0;

  if (status === 'loading') return null;
  if (!user || !role) return <Redirect href="/welcome" />;

  const back = () => (router.canGoBack() ? router.back() : router.replace(`/${role}`));

  const header = (
    <View style={styles.header}>
      <View style={styles.searchRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('search.back')} onPress={back} hitSlop={6} style={styles.iconButton} testID="search-back">
          <ArrowLeft size={tokens.iconSize.lg} color={tokens.color.foreground} />
        </Pressable>
        <SearchBar
          value={input}
          onChangeText={setInput}
          placeholder={t(role === 'client' ? 'search.placeholderClient' : 'search.placeholder')}
          label={t('search.label')}
          autoFocus
          maxLength={MAX_QUERY}
          onSubmitEditing={() => recent.add(input)}
          style={styles.flex}
          testID="search-input"
        />
      </View>
      <ChoiceChips<Category>
        label={t('search.category')}
        hideLabel
        scrollable
        value={category}
        onChange={setCategory}
        options={[{ value: 'all', label: t('search.types.all') }, ...types.map((type) => ({ value: type as Category, label: t(`search.types.${type}`) }))]}
        testID="search-categories"
      />
    </View>
  );

  let body: ReactNode;
  if (input.trim().length === 0) {
    // Nothing typed: the recent searches (kept only on this device), or a quiet hint when there are none.
    body =
      recent.items.length === 0 ? (
        <View style={styles.hint} testID="recent-searches">
          <IconTile icon={Clock} size="lg" />
          <Text variant="small" style={styles.hintText}>
            {t('search.recent.empty')}
          </Text>
        </View>
      ) : (
        <View style={styles.recent} testID="recent-searches">
          <View style={styles.recentHead}>
            <Text variant="caption" weight="semibold" style={styles.recentTitle} accessibilityRole="header">
              {t('search.recent.title')}
            </Text>
            <Button title={t('search.recent.clear')} variant="ghost" size="sm" onPress={recent.clear} testID="recent-clear" />
          </View>
          <Card padding="none" style={styles.card}>
            {recent.items.map((item, index) => (
              <View key={item} style={[styles.recentRow, index > 0 && styles.divider]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('search.recent.run', { query: item })}
                  onPress={() => setInput(item)}
                  style={({ pressed }) => [styles.recentMain, pressed && styles.pressed]}
                  testID={`recent-${item}`}
                >
                  <Clock size={tokens.iconSize.sm + 2} color={tokens.color.muted} />
                  <Text style={styles.flex} numberOfLines={1}>
                    {item}
                  </Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t('search.recent.remove', { query: item })} onPress={() => recent.remove(item)} hitSlop={6} style={styles.iconButton}>
                  <X size={tokens.iconSize.sm} color={tokens.color.muted} />
                </Pressable>
              </View>
            ))}
          </Card>
        </View>
      );
  } else if (!ready) {
    body = <EmptyState icon={SearchIcon} title={t('search.tooShort.title')} description={t('search.tooShort.body', { count: MIN_QUERY })} />;
  } else if (category === 'all') {
    const groups = (overview.data?.groups ?? []).filter((group) => group.items.length > 0);
    body = overview.isPending ? (
      <SkeletonList testID="search-loading" />
    ) : overview.isError ? (
      <ErrorState onRetry={() => void overview.refetch()} retrying={overview.isFetching} offline={(overview.error as { code?: string })?.code === 'network_error'} testID="search-error" />
    ) : groups.length === 0 ? (
      <EmptyState icon={SearchIcon} title={t('search.empty.title')} description={t('search.empty.body', { query })} />
    ) : (
      <View style={styles.groups} accessibilityLiveRegion="polite" testID="search-groups">
        {groups.map((group) => (
          <Card key={group.type} padding="none" style={styles.card} testID={`search-group-${group.type}`}>
            <View style={styles.sectionHead}>
              <Text variant="label" weight="semibold" accessibilityRole="header">
                {t(`search.types.${group.type}`, { defaultValue: group.type })}
              </Text>
              <Text variant="caption">{t('search.count', { count: group.total })}</Text>
            </View>
            {group.items.map((item) => (
              <ResultRow key={`${item.type}-${item.uuid}`} item={item} query={query} onOpen={open} />
            ))}
            {group.total > group.items.length ? (
              <Button
                title={t('search.showAll', { count: group.total })}
                variant="ghost"
                size="sm"
                onPress={() => setCategory(group.type)}
                style={styles.showAll}
                testID={`search-show-all-${group.type}`}
              />
            ) : null}
          </Card>
        ))}
      </View>
    );
  } else {
    body = typed.isPending ? (
      <SkeletonList testID="search-loading" />
    ) : typed.isError ? (
      <ErrorState onRetry={() => void typed.refetch()} retrying={typed.isFetching} testID="search-error" />
    ) : typedItems.length === 0 ? (
      <EmptyState icon={SearchIcon} title={t('search.empty.title')} description={t('search.empty.body', { query })} />
    ) : null;
  }

  const typedList = ready && category !== 'all' && typedItems.length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']} testID="search-screen">
      {typedList ? (
        <FlatList
          data={typedItems}
          keyExtractor={(item) => `${item.type}-${item.uuid}`}
          renderItem={({ item }) => <ResultRow item={item} query={query} onOpen={open} />}
          ListHeaderComponent={
            <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
              {header}
              <Text variant="caption" accessibilityLiveRegion="polite">
                {t('search.count', { count: typedTotal })}
              </Text>
            </View>
          }
          ListFooterComponent={
            typed.hasNextPage ? (
              <Button title={t('search.loadMore')} variant="secondary" loading={typed.isFetchingNextPage} onPress={() => void typed.fetchNextPage()} style={styles.showAll} testID="search-load-more" />
            ) : undefined
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (typed.hasNextPage && !typed.isFetchingNextPage) void typed.fetchNextPage();
          }}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          windowSize={7}
          removeClippedSubviews
          contentContainerStyle={styles.listContent}
          testID="search-type-list"
        />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
            {header}
            {body}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: tokens.color.background },
    scroll: { padding: tokens.space.md },
    listContent: { padding: tokens.space.md, gap: tokens.space.xs },
    column: { width: '100%', alignSelf: 'center', gap: tokens.space.md },
    header: { gap: tokens.space.sm + 4, minWidth: 0 },
    searchRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minWidth: 0 },
    hint: { alignItems: 'center', gap: tokens.space.sm + 4, paddingTop: tokens.space.xxl, paddingHorizontal: tokens.space.lg },
    hintText: { textAlign: 'center' },
    recent: { gap: tokens.space.xs },
    recentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: tokens.space.xs },
    recentTitle: { textTransform: 'uppercase', letterSpacing: 0.6 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
    flex: { flex: 1, minWidth: 0 },
    iconButton: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: tokens.radius.pill },
    groups: { gap: tokens.space.md },
    card: { overflow: 'hidden', gap: 0 },
    sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm, paddingHorizontal: tokens.space.md, paddingTop: tokens.space.sm + 4, paddingBottom: tokens.space.xs },
    pad: { paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.sm + 4 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      minHeight: tokens.layout.touchTarget + tokens.space.md,
      paddingHorizontal: tokens.space.md,
      paddingVertical: tokens.space.sm,
      backgroundColor: tokens.color.surface,
    },
    pressed: { backgroundColor: tokens.color.primarySoft },
    rowText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    mark: { backgroundColor: tokens.color.primarySoft, color: tokens.color.primary },
    showAll: { alignSelf: 'flex-start', marginHorizontal: tokens.space.sm, marginBottom: tokens.space.sm },
    recentRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: tokens.space.md },
    recentMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 4, borderRadius: tokens.radius.control },
  }),
);
