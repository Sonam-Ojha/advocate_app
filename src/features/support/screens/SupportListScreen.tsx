/**
 * More → Support (Phase 16): my support tickets, newest activity first, and the way to a new one.
 *
 * Layout: a heading with the count and one line, the status filter as one row of chips that scrolls sideways, then the
 * tickets (topic icon, subject, status, number · topic, last update). "New ticket" is the floating button (like "New case").
 */
import { Stack, router } from 'expo-router';
import { Clock, LifeBuoy, Plus, SearchX } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Card, EmptyState, IconTile } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, ClearFiltersButton, LinkRow, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';
import { roleOf } from '@/features/shell/routes';
import { useFloatingAction } from '@/features/shell/useFloatingAction';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { TICKET_TOPIC, TicketStatusBadge } from '../components';
import { useTickets } from '../queries';
import { supportRoutes } from '../routes';
import { TICKET_STATUSES, type TicketStatus } from '../types';


export function SupportListScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const role = roleOf(user);
  const [status, setStatus] = useState<TicketStatus | ''>('');
  const [page, setPage] = usePage(status);
  const query = useTickets({ status, page });
  const data = query.data;
  const openNew = useCallback(() => {
    if (role) router.push(supportRoutes(role).new);
  }, [role]);
  const onScroll = useFloatingAction({ key: 'support-new', label: t('support.new'), icon: Plus, onPress: openNew, testID: 'new-ticket', enabled: Boolean(role) });
  if (!role) return null;
  const routes = supportRoutes(role);

  return (
    <Screen testID="support-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()} onScroll={onScroll}>
      <Stack.Screen options={{ title: t('support.title') }} />

      <View style={styles.filterBlock}>
        <View style={styles.listHeader}>
          <Text variant="title" weight="bold">
            {t('support.yourTickets')}
          </Text>
          {data && data.pagination.total > 0 ? <Badge tone="primary" label={String(data.pagination.total)} /> : null}
        </View>
        <Text variant="caption">{t('support.description')}</Text>
        <ChoiceChips<TicketStatus | ''>
          label={t('support.statusFilter')}
          hideLabel
          scrollable
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: t('support.anyStatus') }, ...TICKET_STATUSES.map((value) => ({ value, label: t(`support.status.${value}`) }))]}
          testID="ticket-status-filter"
        />
      </View>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />

      {data && data.items.length === 0 ? (
        <Card>
          {status ? (
            <EmptyState icon={SearchX} title={t('support.noMatches')} action={<ClearFiltersButton onPress={() => setStatus('')} />} />
          ) : (
            <EmptyState icon={LifeBuoy} title={t('support.emptyTitle')} description={t('support.emptyDescription')} />
          )}
        </Card>
      ) : null}

      {data && data.items.length > 0 ? (
        <>
          <Card padding="none" style={s.listCard} testID="tickets-list">
            {data.items.map((ticket, index) => {
              const topic = TICKET_TOPIC[ticket.category] ?? TICKET_TOPIC.other;
              return (
                <LinkRow key={ticket.uuid} href={routes.ticket(ticket.uuid)} first={index === 0} label={`${ticket.number}: ${ticket.subject}`} testID={`ticket-row-${ticket.uuid}`}>
                  <View style={styles.ticket}>
                    <IconTile icon={topic.icon} tone={topic.tone} />
                    <View style={styles.ticketText}>
                      <View style={s.between}>
                        <Text weight="semibold" style={s.flex} numberOfLines={2}>
                          {ticket.subject}
                        </Text>
                        <TicketStatusBadge status={ticket.status} />
                      </View>
                      <Text variant="small" numberOfLines={1}>
                        {[ticket.number, t(`support.categories.${ticket.category}`)].join(' · ')}
                      </Text>
                      {ticket.last_activity_at ? (
                        <View style={styles.activity}>
                          <Clock size={12} color={tokens.color.muted} />
                          <Text variant="caption">{t('support.lastActivity', { date: formatDateTime(ticket.last_activity_at, i18n.language) })}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </LinkRow>
              );
            })}
          </Card>
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
      {/* Room so the floating New ticket button never covers the last row. */}
      <View style={styles.fabSpace} />
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    filterBlock: { gap: tokens.space.sm },
    listHeader: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    ticket: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm + 4 },
    ticketText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    activity: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
    fabSpace: { height: 64 },
  }),
);
