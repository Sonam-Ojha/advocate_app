import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Handshake, Paperclip, SearchX, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState, SegmentedControl } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { StatGrid } from '@/features/finance/components';
import { ChoiceChips, LinkRow, Pager, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';
import { tokens } from '@/theme/tokens';

import { NetworkState, ReferralStatusBadge, networkReady } from '../components';
import { useReferrals } from '../queries';
import { networkRoutes } from '../routes';
import { REFERRAL_STATUSES, type ReferralBox, type ReferralStatus } from '../types';

/** Advocate network → Referrals: the matters referred to the advocate, and the ones they referred to others. */
export function ReferralsListScreen() {
  const { t, i18n } = useTranslation();
  const params = useLocalSearchParams<{ box?: string }>();
  const [box, setBox] = useState<ReferralBox>(params.box === 'sent' ? 'sent' : 'received');
  const [status, setStatus] = useState<ReferralStatus | ''>('');
  const [page, setPage] = usePage(`${box}|${status}`);
  const query = useReferrals({ box, status, page });
  const data = query.data;

  return (
    <Screen testID="referrals-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('referrals.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('referrals.description')}</Text>
        <Link href={networkRoutes.newReferral()} asChild>
          <Button title={t('referrals.new')} icon={Send} testID="new-referral" />
        </Link>
      </View>

      <NetworkState query={query} />

      {data && networkReady(query) ? (
        <>
          <Card testID="referral-dashboard">
            <StatGrid
              items={
                box === 'received'
                  ? [
                      { key: 'pending', label: t('referrals.dashboard.receivedPending'), value: String(data.dashboard.received_pending), tone: data.dashboard.received_pending > 0 ? 'warning' : 'default' },
                      { key: 'accepted', label: t('referrals.dashboard.receivedAccepted'), value: String(data.dashboard.received_accepted) },
                      { key: 'total', label: t('referrals.dashboard.receivedTotal'), value: String(data.dashboard.received_total) },
                      { key: 'completed', label: t('referrals.dashboard.completed'), value: String(data.dashboard.completed) },
                    ]
                  : [
                      { key: 'pending', label: t('referrals.dashboard.sentPending'), value: String(data.dashboard.sent_pending) },
                      { key: 'accepted', label: t('referrals.dashboard.sentAccepted'), value: String(data.dashboard.sent_accepted), tone: 'success' },
                      { key: 'rejected', label: t('referrals.dashboard.sentRejected'), value: String(data.dashboard.sent_rejected) },
                      { key: 'total', label: t('referrals.dashboard.sentTotal'), value: String(data.dashboard.sent_total) },
                    ]
              }
            />
          </Card>

          <Card>
            <SegmentedControl<ReferralBox>
              label={t('referrals.show')}
              value={box}
              onChange={setBox}
              options={[
                { value: 'received', label: t('referrals.box.received') },
                { value: 'sent', label: t('referrals.box.sent') },
              ]}
              testID="referral-box"
            />
            <ChoiceChips<ReferralStatus | ''>
              label={t('referrals.statusFilter')}
              value={status}
              onChange={setStatus}
              options={[{ value: '', label: t('referrals.anyStatus') }, ...REFERRAL_STATUSES.map((value) => ({ value, label: t(`referrals.status.${value}`) }))]}
              testID="referral-status-filter"
            />
          </Card>

          {data.items.length === 0 ? (
            <Card>
              {status ? (
                <EmptyState icon={SearchX} title={t('referrals.noMatchesTitle')} description={t('practice.noMatches')} />
              ) : (
                <EmptyState icon={Handshake} title={t(`referrals.empty.${box}.title`)} description={t(`referrals.empty.${box}.description`)} />
              )}
            </Card>
          ) : (
            <Card padding="none" style={s.listCard} testID="referrals-list">
              {data.items.map((referral, index) => {
                const other = referral.direction === 'sent' ? referral.to : referral.from;
                return (
                  <LinkRow key={referral.uuid} href={networkRoutes.referral(referral.uuid)} first={index === 0} label={`${referral.reference}: ${referral.title}`} testID={`referral-row-${referral.uuid}`}>
                    <View style={s.between}>
                      <Text weight="semibold" style={s.flex} numberOfLines={2}>
                        {referral.title}
                      </Text>
                      <ReferralStatusBadge status={referral.status} />
                    </View>
                    <Text variant="small" numberOfLines={1}>
                      {[referral.reference, t(`practice.category.${referral.case_type}`, { defaultValue: referral.case_type }), referral.court].filter(Boolean).join(' · ')}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {t(referral.direction === 'sent' ? 'referrals.toAdvocate' : 'referrals.fromAdvocate', { name: other.name })} · {formatDateTime(referral.created_at, i18n.language)}
                    </Text>
                    {referral.files_count > 0 ? (
                      <View style={s.wrapRow}>
                        <Paperclip size={14} color={tokens.color.muted} />
                        <Text variant="caption">{t('referrals.documents', { count: referral.files_count })}</Text>
                      </View>
                    ) : null}
                  </LinkRow>
                );
              })}
            </Card>
          )}
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
    </Screen>
  );
}
