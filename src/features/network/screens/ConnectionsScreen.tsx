import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Check, Search, UserMinus, UsersRound, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState, Notice, SegmentedControl } from '@/components/ui';
import { formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { ConfirmAction, Pager, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';

import { AdvocateSummary, NetworkState, networkReady } from '../components';
import { useConnectionActions, useConnections } from '../queries';
import { networkRoutes } from '../routes';
import type { Connection, ConnectionBox } from '../types';

const BOXES: ConnectionBox[] = ['connections', 'received', 'sent'];

/** Advocate network → Connections: the advocate's connections, and the requests received and sent. */
export function ConnectionsScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ box?: string }>();
  const [box, setBox] = useState<ConnectionBox>(BOXES.includes(params.box as ConnectionBox) ? (params.box as ConnectionBox) : 'connections');
  const [page, setPage] = usePage(box);
  const query = useConnections(box, page);
  const actions = useConnectionActions();
  const data = query.data;
  const failure = formError(actions.accept.error ?? actions.reject.error ?? actions.remove.error, t('practice.saveError'), t('auth.networkError'));
  const count = (key: ConnectionBox) => (data ? ` (${data.counts[key]})` : '');

  return (
    <Screen testID="connections-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('network.connections.title') }} />
      <Text variant="small">{t('network.connections.description')}</Text>
      <SegmentedControl<ConnectionBox>
        label={t('network.connections.show')}
        value={box}
        onChange={setBox}
        scrollable
        options={BOXES.map((value) => ({ value, label: `${t(`network.box.${value}`)}${count(value)}` }))}
        testID="connection-box"
      />
      {failure ? <Notice tone="danger" message={failure} testID="connection-error" /> : null}
      <NetworkState query={query} />

      {data && networkReady(query) ? (
        <>
          {data.items.length === 0 ? (
            <Card>
              <EmptyState icon={UsersRound} title={t(`network.connections.empty.${box}.title`)} description={t(`network.connections.empty.${box}.description`)} />
              {box === 'connections' ? (
                <Link href={networkRoutes.find} asChild>
                  <Button title={t('network.nav.find')} variant="secondary" size="sm" icon={Search} testID="find-from-connections" />
                </Link>
              ) : null}
            </Card>
          ) : (
            <View style={s.gap} testID="connections-list">
              {data.items.map((connection) => (
                <ConnectionCard key={connection.uuid} connection={connection} box={box} actions={actions} />
              ))}
            </View>
          )}
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
    </Screen>
  );
}

function ConnectionCard({ connection, box, actions }: { connection: Connection; box: ConnectionBox; actions: ReturnType<typeof useConnectionActions> }) {
  const { t, i18n } = useTranslation();
  const { accept, reject, remove } = actions;
  const name = connection.advocate.name;
  const acting = (mutation: { isPending: boolean; variables?: string }) => mutation.isPending && mutation.variables === connection.uuid;
  const busy = accept.isPending || reject.isPending || remove.isPending;

  return (
    <Card testID={`connection-${connection.uuid}`}>
      <AdvocateSummary advocate={connection.advocate} />
      {connection.message ? <Text variant="small">{t('network.connections.message', { message: connection.message })}</Text> : null}
      <Text variant="caption">
        {box === 'connections'
          ? t('network.connections.since', { date: formatDateTime(connection.responded_at, i18n.language) })
          : t('network.connections.requested', { date: formatDateTime(connection.requested_at, i18n.language) })}
      </Text>
      <View style={s.wrapRow}>
        <Link href={networkRoutes.advocate(connection.advocate.uuid)} asChild>
          <Button title={t('network.connections.viewProfile')} variant="ghost" size="sm" testID={`view-${connection.uuid}`} />
        </Link>
        {box === 'received' ? (
          <>
            <Button title={t('network.actions.accept')} size="sm" icon={Check} loading={acting(accept)} disabled={busy} onPress={() => accept.mutate(connection.uuid)} testID={`accept-${connection.uuid}`} />
            <ConfirmAction
              label={t('network.actions.decline')}
              question={t('network.actions.declineQuestion', { name })}
              confirmLabel={t('network.actions.decline')}
              variant="danger"
              icon={X}
              pending={acting(reject)}
              onConfirm={() => reject.mutate(connection.uuid)}
            />
          </>
        ) : null}
        {box === 'sent' ? (
          <ConfirmAction
            label={t('network.actions.withdraw')}
            question={t('network.actions.withdrawQuestion', { name })}
            confirmLabel={t('network.actions.withdraw')}
            icon={X}
            pending={acting(remove)}
            onConfirm={() => remove.mutate(connection.uuid)}
          />
        ) : null}
        {box === 'connections' ? (
          <ConfirmAction
            label={t('network.actions.remove')}
            question={t('network.actions.removeQuestion', { name })}
            confirmLabel={t('network.actions.remove')}
            variant="danger"
            icon={UserMinus}
            pending={acting(remove)}
            onConfirm={() => remove.mutate(connection.uuid)}
          />
        ) : null}
      </View>
    </Card>
  );
}
