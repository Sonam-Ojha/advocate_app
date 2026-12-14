import { Link, Stack } from 'expo-router';
import { SearchX, UserPlus, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCurrentPractice } from '@/features/chambers/queries';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Button, Card, EmptyState, TextField } from '@/components/ui';

import { ArchivedBadge, ChoiceChips, LinkRow, Pager, PortalBadge, QueryState, practiceStyles as s, ClearFiltersButton } from '../components';
import { useDebouncedValue, usePage } from '../hooks';
import { useClients } from '../queries';
import { practiceRoutes } from '../routes';

type StateFilter = 'active' | 'archived';
type PortalFilter = '' | 'linked' | 'invited' | 'none';

/** Advocate: clients with search, filters and pages. */
export function ClientsListScreen() {
  const { t } = useTranslation();
  const { can } = useCurrentPractice();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [state, setState] = useState<StateFilter>('active');
  const [portal, setPortal] = useState<PortalFilter>('');
  const [page, setPage] = usePage(JSON.stringify([q, state, portal]));

  const query = useClients({ q, state, portal, sort: 'name', page });
  const data = query.data;
  const filtered = Boolean(q || portal || state !== 'active');
  const clearFilters = () => {
    setSearch('');
    setState('active');
    setPortal('');
  };

  return (
    <Screen testID="clients-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('practice.clients.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('practice.clients.description')}</Text>
        {can('cases.manage') ? (
          <Link href={practiceRoutes.newClient} asChild>
            <Button title={t('practice.clients.add')} icon={UserPlus} testID="new-client" />
          </Link>
        ) : null}
      </View>

      <Card>
        <TextField
          label={t('practice.clients.search')}
          placeholder={t('practice.clients.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ChoiceChips<PortalFilter>
          label={t('practice.filters.portal')}
          value={portal}
          onChange={setPortal}
          options={[
            { value: '', label: t('practice.filters.any') },
            { value: 'linked', label: t('practice.portal.linked') },
            { value: 'invited', label: t('practice.portal.invited') },
            { value: 'none', label: t('practice.portal.none') },
          ]}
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
              <EmptyState icon={SearchX} title={t('practice.clients.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={Users} title={t('practice.clients.emptyTitle')} description={t('practice.clients.emptyDescription')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard} testID="clients-list">
            {data.items.map((client, index) => (
              <LinkRow key={client.uuid} href={practiceRoutes.client(client.uuid)} first={index === 0} label={client.name} testID={`client-row-${client.uuid}`}>
                <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
                  <Avatar name={client.name} size={36} />
                  <View style={s.flex}>
                    <Text weight="semibold" numberOfLines={1}>
                      {client.name}
                    </Text>
                    <Text variant="small" numberOfLines={1}>
                      {[client.phone ?? client.email, t('practice.clients.columnCases') + ': ' + (client.cases_count ?? 0)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </View>
                <View style={s.wrapRow}>
                  <PortalBadge status={client.portal.status} />
                  {client.archived ? <ArchivedBadge /> : null}
                </View>
              </LinkRow>
            ))}
          </Card>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}
