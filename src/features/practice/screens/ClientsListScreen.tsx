import { Link, Stack, router } from 'expo-router';
import { Archive, Briefcase, ChevronRight, Mail, Phone, SearchX, UserPlus, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Card, EmptyState, SearchBar, SegmentedControl } from '@/components/ui';
import { type Tone } from '@/components/ui/tones';
import { useCurrentPractice } from '@/features/chambers/queries';
import { solidTone } from '@/features/dashboard/StatTiles';
import { fabClearance } from '@/features/shell/fab';
import { useFloatingAction } from '@/features/shell/useFloatingAction';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ArchivedBadge, Pager, PortalBadge, QueryState, ClearFiltersButton } from '../components';
import { useDebouncedValue, usePage } from '../hooks';
import { useClients } from '../queries';
import { practiceRoutes } from '../routes';
import type { PortalStatus } from '../types';

type StateFilter = 'active' | 'archived';
type PortalFilter = '' | 'linked' | 'invited' | 'none';
type ClientItem = NonNullable<ReturnType<typeof useClients>['data']>['items'][number];

const PORTAL_TONE: Record<PortalStatus, Tone> = { none: 'neutral', invited: 'primary', expired: 'warning', linked: 'success' };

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
  const archived = state === 'archived';
  const clearFilters = () => {
    setSearch('');
    setState('active');
    setPortal('');
  };
  const canManage = can('cases.manage');

  // Floating "Add client" where the Legal AI button sits on the home screen; label only at the top and while scrolling up.
  const openNewClient = useCallback(() => router.push(practiceRoutes.newClient), []);
  const onScroll = useFloatingAction({ key: 'clients-new', label: t('practice.clients.add'), icon: UserPlus, onPress: openNewClient, testID: 'new-client', enabled: canManage });

  return (
    <Screen testID="clients-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()} onScroll={onScroll}>
      <Stack.Screen options={{ title: t('practice.clients.title') }} />

      <View>
        <Text variant="title" weight="bold">
          {data ? t('practice.clients.count', { count: data.pagination.total }) : t('practice.clients.title')}
        </Text>
        <Text variant="caption" numberOfLines={2}>
          {t('practice.clients.description')}
        </Text>
      </View>

      <SearchBar
        label={t('practice.clients.search')}
        placeholder={t('practice.clients.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        testID="clients-search"
      />

      <SegmentedControl<PortalFilter>
        label={t('practice.filters.portal')}
        value={portal}
        onChange={setPortal}
        scrollable
        options={[
          { value: '', label: t('practice.filters.any') },
          { value: 'linked', label: t('practice.portal.linked') },
          { value: 'invited', label: t('practice.portal.invited') },
          { value: 'none', label: t('practice.portal.none') },
        ]}
        testID="portal-filter"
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
              <EmptyState icon={SearchX} title={t('practice.clients.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={Users} title={t('practice.clients.emptyTitle')} description={t('practice.clients.emptyDescription')} />
            )}
          </Card>
        ) : (
          <View style={[styles.list, canManage && styles.fabRoom]} testID="clients-list">
            {data.items.map((client) => (
              <ClientCard key={client.uuid} client={client} />
            ))}
          </View>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}

/** One client: avatar, name, contact and number of cases, with the portal status colouring the edge. */
function ClientCard({ client }: { client: ClientItem }) {
  const { t } = useTranslation();
  const tone = PORTAL_TONE[client.portal.status];
  const contact = client.phone ?? client.email;
  const ContactIcon = client.phone ? Phone : Mail;

  return (
    <Link href={practiceRoutes.client(client.uuid)} asChild>
      <CardPressable accessibilityRole="link" accessibilityLabel={client.name} testID={`client-row-${client.uuid}`}>
        <View style={[styles.accent, { backgroundColor: solidTone(tone) }]} />
        <View style={styles.cardTop}>
          <Avatar name={client.name} size={44} />
          <View style={styles.flex}>
            <Text weight="semibold" numberOfLines={1}>
              {client.name}
            </Text>
            {contact ? (
              <View style={styles.metaRow}>
                <ContactIcon size={13} color={tokens.color.muted} />
                <Text variant="caption" numberOfLines={1} style={styles.flex}>
                  {contact}
                </Text>
              </View>
            ) : null}
            <View style={styles.metaRow}>
              <Briefcase size={13} color={tokens.color.muted} />
              <Text variant="caption" numberOfLines={1}>
                {t('practice.clients.columnCases')}: {client.cases_count ?? 0}
              </Text>
            </View>
          </View>
          <ChevronRight size={18} color={tokens.color.muted} />
        </View>
        <View style={styles.badges}>
          <PortalBadge status={client.portal.status} />
          {client.archived ? <ArchivedBadge /> : null}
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
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, marginTop: 4 },
    badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.xs + 2 },
  }),
);
