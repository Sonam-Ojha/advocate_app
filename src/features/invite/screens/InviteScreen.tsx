import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Copy, Gift, Share2, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, SegmentedControl, useToast, type Tone } from '@/components/ui';
import { env } from '@/config/env';
import { formatDay, formatMoney } from '@/features/billing/format';
import { Pager, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useMyReferral, useMyReferrals, useMyRewards } from '../queries';
import type { MyReferralSummary, PlatformReferralStatus, ReferralPortal, ReferralRewardItem, RewardStatus, RewardType } from '../types';

const REFERRAL_TONES: Record<PlatformReferralStatus, Tone> = { registered: 'primary', qualified: 'accent', rewarded: 'success', rejected: 'neutral' };
const REWARD_TONES: Record<RewardStatus, Tone> = { pending: 'warning', granted: 'success', expired: 'neutral', revoked: 'danger' };

type TFn = TFunction;

/** "30 extra subscription days", "10% off a subscription", … (rewards are never cash). */
export function rewardText(
  reward: { type: RewardType; value: number; feature_key?: string | null; discount_type?: string | null },
  t: TFn,
  language: string | undefined,
): string {
  switch (reward.type) {
    case 'extra_days':
      return t('invite.rewardText.extra_days', { count: reward.value });
    case 'extra_ai':
      return t('invite.rewardText.extra_ai', { count: reward.value });
    case 'feature_access':
      return reward.feature_key
        ? t('invite.rewardText.feature_access', { count: reward.value, feature: t(`billing.features.${reward.feature_key}`, { defaultValue: reward.feature_key }) })
        : t('invite.rewardText.feature_access_any', { count: reward.value });
    default:
      if (reward.discount_type === 'percent') return t('invite.rewardText.coupon_percent', { value: reward.value });
      if (reward.discount_type === 'fixed') return t('invite.rewardText.coupon_fixed', { amount: formatMoney(reward.value, 'INR', language) });
      return t('invite.rewardText.coupon_any');
  }
}

/** More → Invite and earn (Phase 17 D13): my code and link, how it works, who joined, my rewards. Advocates and clients. */
export function InviteScreen({ role }: { role: ReferralPortal }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ view?: string }>();
  const summary = useMyReferral(role);
  const [view, setView] = useState<'invites' | 'rewards'>(params.view === 'rewards' ? 'rewards' : 'invites');
  const wide = useDeviceLayout().columns > 1;
  const data = summary.data;

  return (
    <Screen testID="invite-screen" refreshing={summary.isRefetching} onRefresh={() => void summary.refetch()}>
      <Stack.Screen options={{ title: t('invite.title') }} />
      <Text variant="small">{t('invite.description')}</Text>
      <QueryState isPending={summary.isPending} isError={summary.isError} error={summary.error} retrying={summary.isFetching} skeleton="detail" onRetry={() => void summary.refetch()} />
      {data && !data.enabled ? (
        <Card testID="invite-closed">
          <EmptyState icon={Gift} title={t('invite.closedTitle')} description={t('invite.closedDescription')} />
        </Card>
      ) : null}
      {data?.enabled ? (
        wide ? (
          <View style={styles.row} testID="invite-columns">
            <View style={styles.half}>
              <ShareSection data={data} wide />
            </View>
            <View style={styles.half}>
              <HowSection data={data} />
            </View>
          </View>
        ) : (
          <>
            <ShareSection data={data} wide={false} />
            <HowSection data={data} />
          </>
        )
      ) : null}
      {data ? <Counts data={data} wide={wide} /> : null}
      {data ? (
        <>
          <SegmentedControl
            label={t('invite.listLabel')}
            value={view}
            onChange={setView}
            options={[
              { value: 'invites', label: t('invite.historyTitle'), icon: Users },
              { value: 'rewards', label: t('invite.rewardsTitle'), icon: Gift },
            ]}
            testID="invite-view"
          />
          {view === 'invites' ? <Invites role={role} /> : <Rewards role={role} />}
        </>
      ) : null}
      <Text variant="caption">{t('invite.noCash')}</Text>
    </Screen>
  );
}

function ShareSection({ data, wide }: { data: MyReferralSummary; wide: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const code = data.code ?? '';
  const link = data.link ?? '';
  const message = t('invite.shareMessage', { app: env.appName, link, code });

  const copy = (text: string, done: string) =>
    Clipboard.setStringAsync(text).then(
      () => toast.show({ message: done, tone: 'success' }),
      () => toast.show({ message: t('invite.copyFailed'), tone: 'danger' }),
    );

  return (
    <Section title={t('invite.shareTitle')} description={t('invite.shareDescription')} testID="invite-share">
      <View style={s.gap}>
        <Text variant="caption">{t('invite.yourCode')}</Text>
        <Text variant="title" selectable accessibilityLabel={`${t('invite.yourCode')}: ${code.split('').join(' ')}`} testID="invite-code">
          {code}
        </Text>
        {link ? (
          <>
            <Text variant="caption">{t('invite.link')}</Text>
            <Text selectable testID="invite-link">
              {link}
            </Text>
          </>
        ) : null}
        <View style={styles.actions}>
          <Button title={t('invite.share')} icon={Share2} onPress={() => void Share.share({ message }).catch(() => undefined)} block={!wide} testID="invite-share-button" />
          <Button title={t('invite.copyCode')} variant="secondary" icon={Copy} onPress={() => void copy(code, t('invite.codeCopied'))} block={!wide} testID="invite-copy-code" />
          {link ? (
            <Button title={t('invite.copyLink')} variant="secondary" icon={Copy} onPress={() => void copy(link, t('invite.linkCopied'))} block={!wide} testID="invite-copy-link" />
          ) : null}
        </View>
      </View>
    </Section>
  );
}

function HowSection({ data }: { data: MyReferralSummary }) {
  const { t, i18n } = useTranslation();
  const rule = data.qualification?.rule;
  const reward = (value: { type: RewardType; value: number } | null) => (value ? rewardText(value, t, i18n.language) : t('invite.noReward'));
  return (
    <Section title={t('invite.howTitle')} testID="invite-how">
      <View style={s.gap}>
        <View>
          <Text variant="caption">{t('invite.youGet')}</Text>
          <Text weight="semibold" testID="invite-you-get">
            {reward(data.rewards?.referrer ?? null)}
          </Text>
        </View>
        <View>
          <Text variant="caption">{t('invite.theyGet')}</Text>
          <Text weight="semibold" testID="invite-they-get">
            {reward(data.rewards?.referee ?? null)}
          </Text>
        </View>
        {rule === 'first_payment' ? <Text variant="small">{t('invite.ruleFirstPayment')}</Text> : null}
        {rule === 'verified_phone_and_cases' ? <Text variant="small">{t('invite.rulePhoneCases', { count: data.qualification?.min_cases ?? 0 })}</Text> : null}
        <Text variant="small">{t('invite.ruleExpiry')}</Text>
        <Text variant="small">{t('invite.ruleFair')}</Text>
        {data.ends_at ? <Text variant="small">{t('invite.endsOn', { date: formatDay(data.ends_at, i18n.language) })}</Text> : null}
      </View>
    </Section>
  );
}

function Counts({ data, wide }: { data: MyReferralSummary; wide: boolean }) {
  const { t } = useTranslation();
  const items = [
    { key: 'invited', label: t('invite.invited'), value: data.counts.invited },
    { key: 'qualified', label: t('invite.qualified'), value: data.counts.qualified },
    { key: 'rewards', label: t('invite.rewardsGranted'), value: data.counts.rewards_granted },
  ];
  return (
    <View style={[styles.counts, wide && styles.countsWide]} testID="invite-counts">
      {items.map((item) => (
        <Card key={item.key} style={styles.count} testID={`invite-count-${item.key}`}>
          <View accessible accessibilityLabel={`${item.label}: ${item.value}`}>
            <Text variant="title">{String(item.value)}</Text>
            <Text variant="small">{item.label}</Text>
          </View>
        </Card>
      ))}
    </View>
  );
}

function Invites({ role }: { role: ReferralPortal }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = usePage('invites');
  const list = useMyReferrals(role, page);
  return (
    <>
      <QueryState isPending={list.isPending} isError={list.isError} error={list.error} retrying={list.isFetching} onRetry={() => void list.refetch()} />
      {list.data && list.data.items.length === 0 ? <EmptyState icon={Users} title={t('invite.historyEmpty')} description={t('invite.historyEmptyHint')} /> : null}
      {list.data && list.data.items.length > 0 ? (
        <View style={s.gap} testID="invite-history">
          <Text variant="caption">{t('invite.privacyNote')}</Text>
          {list.data.items.map((item) => (
            <Card key={item.uuid} testID={`invite-${item.uuid}`}>
              <View style={s.wrapRow}>
                <Text weight="semibold" style={styles.name}>
                  {item.referee}
                </Text>
                <Badge tone={REFERRAL_TONES[item.status] ?? 'neutral'} label={t(`invite.statuses.${item.status}`, { defaultValue: item.status })} />
              </View>
              {item.registered_at ? <Text variant="caption">{t('invite.joinedOn', { date: formatDay(item.registered_at, i18n.language) })}</Text> : null}
            </Card>
          ))}
        </View>
      ) : null}
      {list.data ? <Pager pagination={list.data.pagination} onChange={setPage} /> : null}
    </>
  );
}

function Rewards({ role }: { role: ReferralPortal }) {
  const { t } = useTranslation();
  const [page, setPage] = usePage('rewards');
  const list = useMyRewards(role, page);
  return (
    <>
      <QueryState isPending={list.isPending} isError={list.isError} error={list.error} retrying={list.isFetching} onRetry={() => void list.refetch()} />
      {list.data && list.data.items.length === 0 ? <EmptyState icon={Gift} title={t('invite.rewardsEmpty')} description={t('invite.rewardsEmptyHint')} /> : null}
      {list.data && list.data.items.length > 0 ? (
        <View style={s.gap} testID="reward-list">
          {list.data.items.map((reward) => (
            <RewardCard key={reward.uuid} reward={reward} />
          ))}
        </View>
      ) : null}
      {list.data ? <Pager pagination={list.data.pagination} onChange={setPage} /> : null}
    </>
  );
}

function RewardCard({ reward }: { reward: ReferralRewardItem }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const day = (iso: string | null) => formatDay(iso, i18n.language);
  const when =
    reward.status === 'revoked' && reward.revoked_at
      ? t('invite.revokedOn', { date: day(reward.revoked_at) })
      : reward.status === 'expired' && reward.expires_at
        ? t('invite.expiredOn', { date: day(reward.expires_at) })
        : null;
  return (
    <Card testID={`reward-${reward.uuid}`}>
      <View style={s.gap}>
        <View style={s.wrapRow}>
          <Text weight="semibold" style={styles.name}>
            {rewardText(reward, t, i18n.language)}
          </Text>
          <Badge tone={REWARD_TONES[reward.status] ?? 'neutral'} label={t(`invite.rewardStatuses.${reward.status}`, { defaultValue: reward.status })} />
        </View>
        <Text variant="caption">{t(`invite.beneficiary.${reward.beneficiary}`)}</Text>
        {reward.granted_at ? <Text variant="caption">{t('invite.grantedOn', { date: day(reward.granted_at) })}</Text> : null}
        {reward.expires_at && (reward.status === 'granted' || reward.status === 'pending') ? (
          <Text variant="caption" testID={`reward-expiry-${reward.uuid}`}>
            {t('invite.expiresOn', { date: day(reward.expires_at) })}
          </Text>
        ) : null}
        {when ? <Text variant="caption">{when}</Text> : null}
        {reward.status === 'pending' ? (
          <Text variant="small">{t(`invite.pendingReasons.${reward.pending_reason ?? 'other'}`, { defaultValue: t('invite.pendingReasons.other') })}</Text>
        ) : null}
        {reward.coupon_code ? (
          <View style={s.gap} testID={`reward-coupon-${reward.uuid}`}>
            <Text variant="caption">{t('invite.couponCode')}</Text>
            <Text weight="semibold" selectable>
              {reward.coupon_code}
            </Text>
            <Button
              title={t('invite.copyCoupon')}
              variant="secondary"
              size="sm"
              icon={Copy}
              style={styles.alignStart}
              onPress={() =>
                void Clipboard.setStringAsync(reward.coupon_code ?? '').then(
                  () => toast.show({ message: t('invite.couponCopied'), tone: 'success' }),
                  () => toast.show({ message: t('invite.copyFailed'), tone: 'danger' }),
                )
              }
              testID={`copy-coupon-${reward.uuid}`}
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
    half: { flex: 1, minWidth: 0, gap: tokens.space.md },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    counts: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    countsWide: { flexWrap: 'nowrap' },
    count: { flexGrow: 1, flexBasis: '30%', minWidth: 0 },
    name: { minWidth: 0, flexBasis: '100%' },
    alignStart: { alignSelf: 'flex-start' },
  }),
);
