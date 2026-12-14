import { Link, Stack } from 'expo-router';
import { Handshake, Search, Send, UserRound, UsersRound } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Notice } from '@/components/ui';
import { NavCard, StatGrid } from '@/features/finance/components';
import { Section, practiceStyles as s } from '@/features/practice/components';

import { NetworkState, networkReady } from '../components';
import { useNetworkOverview } from '../queries';
import { networkRoutes } from '../routes';

/**
 * Settings → Advocate network: where the advocate's own listing stands, their
 * connections and referrals in numbers, and the way to each screen.
 */
export function NetworkHomeScreen() {
  const { t } = useTranslation();
  const query = useNetworkOverview();
  const data = query.data;

  return (
    <Screen testID="network-home" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('network.title') }} />
      <Text variant="small">{t('network.description')}</Text>
      <NetworkState query={query} />

      {data && networkReady(query) ? (
        <>
          {data.profile.is_listed ? (
            <View style={s.wrapRow}>
              <Badge tone="success" label={t('network.home.listed')} testID="network-listed" />
              {data.profile.complete ? null : <Badge tone="warning" label={t('network.home.incomplete')} />}
            </View>
          ) : (
            <Section title={t('network.home.notListedTitle')} description={t('network.home.notListedDescription')} testID="network-not-listed">
              <Link href={networkRoutes.profile} asChild>
                <Button title={t('network.home.setUpProfile')} icon={UserRound} testID="set-up-profile" />
              </Link>
            </Section>
          )}
          {data.profile.is_listed && !data.profile.complete ? <Notice message={t('network.home.incompleteHint')} /> : null}

          <Section title={t('network.home.connections')} testID="network-connections">
            <StatGrid
              items={[
                { key: 'connections', label: t('network.box.connections'), value: String(data.connections.connections) },
                { key: 'received', label: t('network.box.received'), value: String(data.connections.received), tone: data.connections.received > 0 ? 'warning' : 'default' },
                { key: 'sent', label: t('network.box.sent'), value: String(data.connections.sent) },
              ]}
            />
            {data.connections.received > 0 ? (
              <Link href={networkRoutes.connections('received')} asChild>
                <Button title={t('network.home.reviewRequests', { count: data.connections.received })} variant="secondary" size="sm" testID="review-requests" />
              </Link>
            ) : null}
          </Section>

          <Section title={t('referrals.dashboard.title')} description={t('referrals.dashboard.description')} testID="network-referrals">
            <StatGrid
              items={[
                {
                  key: 'received-pending',
                  label: t('referrals.dashboard.receivedPending'),
                  value: String(data.referrals.received_pending),
                  tone: data.referrals.received_pending > 0 ? 'warning' : 'default',
                  note: t('referrals.dashboard.ofTotal', { count: data.referrals.received_total }),
                },
                { key: 'received-accepted', label: t('referrals.dashboard.receivedAccepted'), value: String(data.referrals.received_accepted) },
                {
                  key: 'sent-pending',
                  label: t('referrals.dashboard.sentPending'),
                  value: String(data.referrals.sent_pending),
                  note: t('referrals.dashboard.ofTotal', { count: data.referrals.sent_total }),
                },
                { key: 'sent-accepted', label: t('referrals.dashboard.sentAccepted'), value: String(data.referrals.sent_accepted), tone: 'success' },
                { key: 'sent-rejected', label: t('referrals.dashboard.sentRejected'), value: String(data.referrals.sent_rejected) },
                { key: 'completed', label: t('referrals.dashboard.completed'), value: String(data.referrals.completed) },
              ]}
            />
          </Section>

          <NavCard href={networkRoutes.find} icon={Search} title={t('network.nav.find')} description={t('network.nav.findHint')} testID="open-find" />
          <NavCard href={networkRoutes.connections()} icon={UsersRound} title={t('network.nav.connections')} description={t('network.nav.connectionsHint')} testID="open-connections" />
          <NavCard href={networkRoutes.referrals()} icon={Handshake} title={t('network.nav.referrals')} description={t('network.nav.referralsHint')} testID="open-referrals" />
          <NavCard href={networkRoutes.newReferral()} icon={Send} title={t('network.nav.newReferral')} description={t('network.nav.newReferralHint')} testID="open-new-referral" />
          <NavCard href={networkRoutes.profile} icon={UserRound} title={t('network.nav.profile')} description={t('network.nav.profileHint')} testID="open-network-profile" />
        </>
      ) : null}
    </Screen>
  );
}
