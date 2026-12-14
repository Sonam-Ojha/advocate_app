import { Stack } from 'expo-router';
import { Briefcase, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState, TextField } from '@/components/ui';

import { CaseStatusBadge, ChoiceChips, LinkRow, Pager, QueryState, practiceStyles as s, ClearFiltersButton } from '../components';
import { formatDate, relativeDay } from '../format';
import { useDebouncedValue, usePage } from '../hooks';
import { useMyCases } from '../queries';
import { CASE_STATUSES } from '../types';
import { practiceRoutes } from '../routes';

type StatusFilter = '' | (typeof CASE_STATUSES)[number];

/** Client portal: the client's cases (from accepted invitations). */
export function MyCasesScreen() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [status, setStatus] = useState<StatusFilter>('');
  const [page, setPage] = usePage(JSON.stringify([q, status]));

  const query = useMyCases({ q, status, page });
  const data = query.data;
  const filtered = Boolean(q || status);
  const clearFilters = () => {
    setSearch('');
    setStatus('');
  };

  return (
    <Screen testID="my-cases-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('practice.myCases.title') }} />
      <Text variant="small">{t('practice.myCases.description')}</Text>

      <Card>
        <TextField
          label={t('practice.cases.search')}
          placeholder={t('practice.myCases.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
        />
        <ChoiceChips<StatusFilter>
          label={t('practice.cases.status')}
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: t('practice.filters.any') }, ...CASE_STATUSES.map((v) => ({ value: v, label: t(`practice.status.${v}`) }))]}
        />
      </Card>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />

      {data ? (
        data.items.length === 0 ? (
          <Card>
            {filtered ? (
              <EmptyState icon={SearchX} title={t('practice.cases.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={Briefcase} title={t('practice.myCases.emptyTitle')} description={t('practice.myCases.empty')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard} testID="my-cases-list">
            {data.items.map((item, index) => (
              <LinkRow key={item.uuid} href={practiceRoutes.myCase(item.uuid)} first={index === 0} label={item.title}>
                <Text weight="semibold">{item.title}</Text>
                <Text variant="small" numberOfLines={1}>
                  {[item.case_number, item.court_name].filter(Boolean).join(' · ')}
                </Text>
                <CaseStatusBadge status={item.status} />
                <Text variant="caption">
                  {item.next_hearing_date
                    ? `${t('practice.cases.nextOn', { date: formatDate(item.next_hearing_date, i18n.language) })} · ${relativeDay(item.next_hearing_date, t)}`
                    : t('practice.cases.noHearing')}
                </Text>
                {item.advocate ? <Text variant="caption">{t('practice.myCases.advocate', { name: item.advocate.name })}</Text> : null}
              </LinkRow>
            ))}
          </Card>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}
