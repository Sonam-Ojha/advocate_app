/** More → Support (Phase 16): my support tickets, newest activity first, and the way to a new one. */
import { Link, Stack } from 'expo-router';
import { LifeBuoy, Plus, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, ClearFiltersButton, LinkRow, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';
import { roleOf } from '@/features/shell/routes';

import { TicketStatusBadge } from '../components';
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
  if (!role) return null;
  const routes = supportRoutes(role);

  return (
    <Screen testID="support-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('support.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('support.description')}</Text>
        <Link href={routes.new} asChild>
          <Button title={t('support.new')} icon={Plus} testID="new-ticket" />
        </Link>
      </View>

      <Card>
        <ChoiceChips<TicketStatus | ''>
          label={t('support.statusFilter')}
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: t('support.anyStatus') }, ...TICKET_STATUSES.map((value) => ({ value, label: t(`support.status.${value}`) }))]}
          testID="ticket-status-filter"
        />
      </Card>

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
            {data.items.map((ticket, index) => (
              <LinkRow key={ticket.uuid} href={routes.ticket(ticket.uuid)} first={index === 0} label={`${ticket.number}: ${ticket.subject}`} testID={`ticket-row-${ticket.uuid}`}>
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
                  <Text variant="caption">{t('support.lastActivity', { date: formatDateTime(ticket.last_activity_at, i18n.language) })}</Text>
                ) : null}
              </LinkRow>
            ))}
          </Card>
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
    </Screen>
  );
}
