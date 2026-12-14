import { Stack } from 'expo-router';
import { SearchX, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState, TextField } from '@/components/ui';
import { ToggleRow } from '@/features/finance/components';
import { ChoiceChips, Pager, practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { CASE_CATEGORIES, type CaseCategory } from '@/features/practice/types';

import { AdvocateRow, NetworkState, networkReady } from '../components';
import { useAdvocateSearch, useNetworkOverview } from '../queries';
import { AVAILABILITIES, type AdvocateAvailability } from '../types';

/**
 * Advocate network → Find advocates: the advocates who chose to be listed, by
 * name, place, court, practice area and availability. The verification badge
 * is the platform's; the app only shows it.
 */
export function FindAdvocatesScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [court, setCourt] = useState('');
  const [area, setArea] = useState<CaseCategory | ''>('');
  const [availability, setAvailability] = useState<AdvocateAvailability | ''>('');
  const [verified, setVerified] = useState(false);
  const [connected, setConnected] = useState(false);
  const q = useDebouncedValue(search);
  const cityQ = useDebouncedValue(city);
  const stateQ = useDebouncedValue(state);
  const courtQ = useDebouncedValue(court);
  const [page, setPage] = usePage(JSON.stringify([q, cityQ, stateQ, courtQ, area, availability, verified, connected]));
  const overview = useNetworkOverview();
  const query = useAdvocateSearch({
    q: q.trim(),
    city: cityQ.trim(),
    state: stateQ.trim(),
    court: courtQ.trim(),
    practice_area: area,
    availability,
    verified,
    connected,
    page,
  });
  const data = query.data;
  const filtered = Boolean(q.trim() || cityQ.trim() || stateQ.trim() || courtQ.trim() || area || availability || verified || connected);
  const areas = overview.data?.options.practice_areas ?? CASE_CATEGORIES;
  const availabilities = overview.data?.options.availability ?? AVAILABILITIES;

  return (
    <Screen testID="find-advocates" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('network.find.title') }} />
      <Text variant="small">{t('network.find.description')}</Text>

      <Card>
        <TextField
          label={t('network.find.search')}
          placeholder={t('network.find.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
          testID="advocate-search"
        />
        <TextField label={t('network.fields.city')} value={city} onChangeText={setCity} autoCorrect={false} testID="filter-city" />
        <TextField label={t('network.fields.state')} value={state} onChangeText={setState} autoCorrect={false} testID="filter-state" />
        <TextField label={t('network.fields.court')} value={court} onChangeText={setCourt} autoCorrect={false} testID="filter-court" />
        <ChoiceChips<CaseCategory | ''>
          label={t('network.fields.practiceArea')}
          value={area}
          onChange={setArea}
          options={[{ value: '', label: t('network.find.any') }, ...areas.map((value) => ({ value, label: t(`practice.category.${value}`, { defaultValue: value }) }))]}
          testID="filter-area"
        />
        <ChoiceChips<AdvocateAvailability | ''>
          label={t('network.fields.availability')}
          value={availability}
          onChange={setAvailability}
          options={[{ value: '', label: t('network.find.any') }, ...availabilities.map((value) => ({ value, label: t(`network.availability.${value}`) }))]}
          testID="filter-availability"
        />
        <ToggleRow label={t('network.find.verifiedOnly')} description={t('network.find.verifiedOnlyHint')} value={verified} onChange={setVerified} testID="filter-verified" />
        <ToggleRow label={t('network.find.connectedOnly')} value={connected} onChange={setConnected} testID="filter-connected" />
      </Card>

      <NetworkState query={query} />

      {data && networkReady(query) ? (
        <>
          {data.items.length === 0 ? (
            <Card>
              {filtered ? (
                <EmptyState icon={SearchX} title={t('network.find.noMatchesTitle')} description={t('network.find.noMatchesDescription')} />
              ) : (
                <EmptyState icon={UsersRound} title={t('network.find.emptyTitle')} description={t('network.find.emptyDescription')} />
              )}
            </Card>
          ) : (
            <>
              <Text variant="caption" testID="advocate-count">
                {t('network.find.count', { count: data.pagination.total })}
              </Text>
              <Card padding="none" style={s.listCard} testID="advocate-list">
                {data.items.map((advocate, index) => (
                  <AdvocateRow key={advocate.uuid} advocate={advocate} first={index === 0} />
                ))}
              </Card>
            </>
          )}
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
    </Screen>
  );
}
