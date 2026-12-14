import { Link, Stack } from 'expo-router';
import { Briefcase, FolderPlus, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState, TextField } from '@/components/ui';
import { useCurrentPractice } from '@/features/chambers/queries';

import { ArchivedBadge, CaseStatusBadge, ChoiceChips, LinkRow, Pager, PriorityBadge, QueryState, practiceStyles as s, ClearFiltersButton } from '../components';
import { daysUntil, formatDate, relativeDay } from '../format';
import { useDebouncedValue, usePage } from '../hooks';
import { useCases } from '../queries';
import { CASE_STATUSES } from '../types';
import { practiceRoutes } from '../routes';

type StatusFilter = '' | (typeof CASE_STATUSES)[number];
type StateFilter = 'active' | 'archived';

/** Advocate: cases with search, status filter and pages. */
export function CasesListScreen() {
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [status, setStatus] = useState<StatusFilter>('');
  const [state, setState] = useState<StateFilter>('active');
  const [page, setPage] = usePage(JSON.stringify([q, status, state]));

  const query = useCases({ q, status, state, sort: 'hearing', page });
  const data = query.data;
  const filtered = Boolean(q || status || state !== 'active');
  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setState('active');
  };

  return (
    <Screen testID="cases-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('practice.cases.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('practice.cases.description')}</Text>
        {can('cases.manage') ? (
          <Link href={practiceRoutes.newCase} asChild>
            <Button title={t('practice.cases.add')} icon={FolderPlus} testID="new-case" />
          </Link>
        ) : null}
      </View>

      <Card>
        <TextField
          label={t('practice.cases.search')}
          placeholder={t('practice.cases.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ChoiceChips<StatusFilter>
          label={t('practice.cases.status')}
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: t('practice.filters.stateAll') }, ...CASE_STATUSES.map((v) => ({ value: v, label: t(`practice.status.${v}`) }))]}
          testID="status-filter"
        />
        <ChoiceChips<StateFilter>
          label={t('practice.filters.state')}
          value={state}
          onChange={setState}
          options={[
            { value: 'active', label: t('practice.filters.stateActive') },
            { value: 'archived', label: t('practice.filters.stateArchived') },
          ]}
        />
      </Card>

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
          <Card padding="none" style={s.listCard} testID="cases-list">
            {data.items.map((item, index) => {
              const overdue = item.next_hearing_date && item.status !== 'closed' && daysUntil(item.next_hearing_date) < 0;
              return (
                <LinkRow key={item.uuid} href={practiceRoutes.case(item.uuid)} first={index === 0} label={item.title} testID={`case-row-${item.uuid}`}>
                  <Text weight="semibold" numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text variant="small" numberOfLines={1}>
                    {[item.case_number, item.court_name].filter(Boolean).join(' · ') || t(`practice.category.${item.category}`)}
                  </Text>
                  {item.clients?.length ? (
                    <Text variant="small" numberOfLines={1}>
                      {item.clients.map((client) => client.name).join(', ')}
                    </Text>
                  ) : null}
                  <View style={s.wrapRow}>
                    <CaseStatusBadge status={item.status} />
                    <PriorityBadge priority={item.priority} />
                    {item.archived ? <ArchivedBadge /> : null}
                    <Text variant="caption" tone={overdue ? 'danger' : 'muted'}>
                      {item.next_hearing_date
                        ? `${formatDate(item.next_hearing_date, i18n.language)} · ${relativeDay(item.next_hearing_date, t)}`
                        : t('practice.cases.noHearing')}
                    </Text>
                  </View>
                </LinkRow>
              );
            })}
          </Card>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}
