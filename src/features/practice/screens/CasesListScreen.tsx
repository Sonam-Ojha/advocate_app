import { Link, Stack, router } from 'expo-router';
import { Archive, Briefcase, CalendarClock, ChevronRight, FolderPlus, Landmark, SearchX, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState, SearchBar, SegmentedControl } from '@/components/ui';
import { softTone, type Tone } from '@/components/ui/tones';
import { useCurrentPractice } from '@/features/chambers/queries';
import { solidTone } from '@/features/dashboard/StatTiles';
import { fabClearance } from '@/features/shell/fab';
import { useFloatingAction } from '@/features/shell/useFloatingAction';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ArchivedBadge, CaseStatusBadge, Pager, PriorityBadge, QueryState, ClearFiltersButton } from '../components';
import { daysUntil, formatDate, relativeDay } from '../format';
import { useDebouncedValue, usePage } from '../hooks';
import { useCases } from '../queries';
import { CASE_STATUSES, type CaseDetail } from '../types';
import { practiceRoutes } from '../routes';

type StatusFilter = '' | (typeof CASE_STATUSES)[number];
type StateFilter = 'active' | 'archived';
type CaseItem = CaseDetail['case'];

const STATUS_TONE: Record<CaseItem['status'], Tone> = { active: 'success', pending: 'warning', closed: 'neutral' };

/** Advocate: cases with search, status filter and pages. */
export function CasesListScreen() {
  const { t } = useTranslation();
  const { can } = useCurrentPractice();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [status, setStatus] = useState<StatusFilter>('');
  const [state, setState] = useState<StateFilter>('active');
  const [page, setPage] = usePage(JSON.stringify([q, status, state]));

  const query = useCases({ q, status, state, sort: 'hearing', page });
  const data = query.data;
  const filtered = Boolean(q || status || state !== 'active');
  const archived = state === 'archived';
  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setState('active');
  };
  const canManage = can('cases.manage');

  // Floating "New case" where the Legal AI button sits on the home screen; label only at the top and while scrolling up.
  const openNewCase = useCallback(() => router.push(practiceRoutes.newCase), []);
  const onScroll = useFloatingAction({ key: 'cases-new', label: t('practice.cases.add'), icon: FolderPlus, onPress: openNewCase, testID: 'new-case', enabled: canManage });

  return (
    <Screen testID="cases-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()} onScroll={onScroll}>
      <Stack.Screen options={{ title: t('practice.cases.title') }} />

      <View style={styles.headRow}>
        <View style={styles.flex}>
          <Text variant="title" weight="bold">
            {data ? t('practice.cases.count', { count: data.pagination.total }) : t('practice.cases.title')}
          </Text>
          <Text variant="caption" numberOfLines={2}>
            {t('practice.cases.description')}
          </Text>
        </View>
      </View>

      <SearchBar
        label={t('practice.cases.search')}
        placeholder={t('practice.cases.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        testID="cases-search"
      />

      <SegmentedControl<StatusFilter>
        label={t('practice.cases.status')}
        value={status}
        onChange={setStatus}
        options={[{ value: '', label: t('practice.filters.stateAll') }, ...CASE_STATUSES.map((v) => ({ value: v, label: t(`practice.status.${v}`) }))]}
        testID="status-filter"
      />

      <Pressable
        onPress={() => setState(archived ? 'active' : 'archived')}
        accessibilityRole="switch"
        accessibilityState={{ checked: archived }}
        accessibilityLabel={t('practice.cases.showArchived')}
        style={[styles.archiveToggle, archived && styles.archiveToggleOn]}
        testID="archived-toggle"
      >
        <Archive size={14} color={archived ? tokens.color.primary : tokens.color.muted} />
        <Text variant="caption" weight="semibold" style={{ color: archived ? tokens.color.primary : tokens.color.muted }}>
          {t('practice.cases.showArchived')}
        </Text>
      </Pressable>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />

      {data ? (
        data.items.length === 0 ? (
          <Card>
            {filtered ? (
              <EmptyState icon={SearchX} title={t('practice.cases.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={Briefcase} title={t('practice.cases.emptyTitle')} description={t('practice.cases.emptyDescription')} />
            )}
          </Card>
        ) : (
          <View style={[styles.list, canManage && styles.fabRoom]} testID="cases-list">
            {data.items.map((item) => (
              <CaseCard key={item.uuid} item={item} />
            ))}
          </View>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}

/** One case: a status-coloured icon, the title, court and clients, badges and the next hearing date. */
function CaseCard({ item }: { item: CaseItem }) {
  const { t, i18n } = useTranslation();
  const tone = STATUS_TONE[item.status];
  const overdue = Boolean(item.next_hearing_date && item.status !== 'closed' && daysUntil(item.next_hearing_date) < 0);
  const meta = [item.case_number, item.court_name].filter(Boolean).join(' · ') || t(`practice.category.${item.category}`);
  const hearingTone: Tone = !item.next_hearing_date ? 'neutral' : overdue ? 'danger' : 'warning';

  return (
    <Link href={practiceRoutes.case(item.uuid)} asChild>
      <CardPressable accessibilityRole="link" accessibilityLabel={item.title} testID={`case-row-${item.uuid}`}>
        <View style={[styles.accent, { backgroundColor: solidTone(tone) }]} />
        <View style={styles.cardTop}>
          <View style={[styles.iconBox, { backgroundColor: softTone[tone].background }]}>
            <Briefcase size={18} color={softTone[tone].foreground} />
          </View>
          <View style={styles.flex}>
            <Text weight="semibold" numberOfLines={2}>
              {item.title}
            </Text>
            <View style={styles.metaRow}>
              <Landmark size={13} color={tokens.color.muted} />
              <Text variant="caption" numberOfLines={1} style={styles.flex}>
                {meta}
              </Text>
            </View>
            {item.clients?.length ? (
              <View style={styles.metaRow}>
                <Users size={13} color={tokens.color.muted} />
                <Text variant="caption" numberOfLines={1} style={styles.flex}>
                  {item.clients.map((client) => client.name).join(', ')}
                </Text>
              </View>
            ) : null}
          </View>
          <ChevronRight size={18} color={tokens.color.muted} />
        </View>

        <View style={styles.cardBottom}>
          <View style={styles.badges}>
            <CaseStatusBadge status={item.status} />
            <PriorityBadge priority={item.priority} />
            {item.archived ? <ArchivedBadge /> : null}
          </View>
          <View style={[styles.hearing, { backgroundColor: softTone[hearingTone].background }]}>
            <CalendarClock size={13} color={softTone[hearingTone].foreground} />
            <Text variant="caption" weight="semibold" numberOfLines={1} style={{ color: softTone[hearingTone].foreground }}>
              {item.next_hearing_date ? `${formatDate(item.next_hearing_date, i18n.language)} · ${relativeDay(item.next_hearing_date, t)}` : t('practice.cases.noHearing')}
            </Text>
          </View>
        </View>
      </CardPressable>
    </Link>
  );
}

/** Builds its own pressed style because `Link asChild` drops a style function on the web. */
function CardPressable({ style: _ignored, ...props }: PressableProps) {
  return <Pressable {...props} style={({ pressed }) => [styles.card, pressed && styles.pressed]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    archiveToggle: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.xs,
      paddingHorizontal: tokens.space.sm + 4,
      paddingVertical: tokens.space.xs + 2,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surface,
    },
    archiveToggleOn: { borderColor: tokens.color.primary, backgroundColor: tokens.color.primarySoft },
    list: { gap: tokens.space.sm + 4 },
    fabRoom: { paddingBottom: fabClearance(1) },
    card: {
      gap: tokens.space.sm + 4,
      padding: tokens.space.md,
      paddingLeft: tokens.space.md + 4,
      borderRadius: 18,
      backgroundColor: tokens.color.surface,
      boxShadow: tokens.shadow.card,
      overflow: 'hidden',
    },
    pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
    accent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
    cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm + 4 },
    iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, marginTop: 4 },
    cardBottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
    badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.xs + 2 },
    hearing: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: tokens.space.sm, paddingVertical: 4, borderRadius: 999 },
  }),
);
