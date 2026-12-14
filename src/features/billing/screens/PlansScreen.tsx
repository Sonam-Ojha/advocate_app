import { Stack } from 'expo-router';
import { Check, CreditCard, LayoutGrid, Minus, Table2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Card, EmptyState, Notice, SegmentedControl } from '@/components/ui';
import { QueryState, practiceStyles as s } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { FeatureRows, useLimitText } from '../components';
import { comparedLimits, formatMoney } from '../format';
import { usePlans, useSubscription } from '../queries';
import { PLAN_FEATURES, PLAN_LIMITS, type BillingPlan, type PlanLimit } from '../types';

type PlansView = 'cards' | 'compare';

/**
 * Settings → Subscription → Plans: a read-only list of the plans offered to this advocate, with their price, features
 * and limits (one column on phones, two on tablets), and a feature-by-feature comparison. There is no purchase in the
 * app (D9, docs/PAYMENT_ARCHITECTURE.md "mobile store billing"): no checkout, no coupon, no outside payment link.
 */
export function PlansScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const plans = usePlans();
  const subscription = useSubscription();
  const [view, setView] = useState<PlansView>('cards');
  const access = subscription.data?.access ?? null;
  const lifetime = access?.status === 'complimentary' && access.complimentary?.type === 'lifetime';
  const wide = layout.columns > 1;
  const list = plans.data?.plans ?? [];

  return (
    <Screen testID="plans-screen" subscriptionBanner={false} refreshing={plans.isRefetching} onRefresh={() => void plans.refetch()}>
      <Stack.Screen options={{ title: t('billing.plans.title') }} />
      <QueryState isPending={plans.isPending} isError={plans.isError} error={plans.error} retrying={plans.isFetching} onRetry={() => void plans.refetch()} />
      {lifetime ? <Notice tone="success" message={t('billing.plans.lifetime')} testID="plans-lifetime" /> : null}
      {plans.data?.free_launch ? <Notice message={t('billing.plans.freeLaunch')} testID="plans-free-launch" /> : null}
      {plans.data && !lifetime ? (
        <Text variant="small" testID="plans-app-note">
          {t('billing.plans.appNote')}
        </Text>
      ) : null}

      {plans.data && list.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title={plans.data.plans_visible === false ? t('billing.plans.hiddenTitle') : t('billing.plans.emptyTitle')}
          description={plans.data.plans_visible === false ? t('billing.plans.hiddenDescription') : t('billing.plans.emptyDescription')}
        />
      ) : null}

      {list.length > 1 ? (
        <SegmentedControl
          label={t('billing.plans.view')}
          value={view}
          onChange={setView}
          options={[
            { value: 'cards', label: t('billing.plans.cards'), icon: LayoutGrid },
            { value: 'compare', label: t('billing.plans.compare'), icon: Table2 },
          ]}
          testID="plans-view"
        />
      ) : null}

      {list.length > 0 && (view === 'cards' || list.length === 1) ? (
        <View style={[styles.list, wide && styles.grid]} testID="plan-cards">
          {list.map((plan) => (
            <PlanCard key={plan.uuid} plan={plan} current={access?.plan?.uuid === plan.uuid} wide={wide} />
          ))}
        </View>
      ) : null}

      {list.length > 1 && view === 'compare' ? <Comparison plans={list} wide={wide} /> : null}

      {plans.data ? (
        <View style={s.gap}>
          {plans.data.trial_days > 0 && !plans.data.free_launch ? <Text variant="caption">{t('billing.plans.trialNote', { count: plans.data.trial_days })}</Text> : null}
          {plans.data.grace_days > 0 ? <Text variant="caption">{t('billing.plans.graceNote', { count: plans.data.grace_days })}</Text> : null}
        </View>
      ) : null}
    </Screen>
  );
}

function PlanCard({ plan, current, wide }: { plan: BillingPlan; current: boolean; wide: boolean }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, plan.currency, i18n.language);
  const days = plan.duration_unit === 'days' && plan.duration_days ? plan.duration_days : null;
  const fixed = plan.fixed_discount_minor ?? 0;
  return (
    <Card padding="lg" style={[styles.card, wide && styles.cardWide]} testID={`plan-${plan.code}`}>
      <View style={s.wrapRow}>
        <Text variant="heading" accessibilityRole="header" style={styles.name}>
          {plan.name}
        </Text>
        {current ? <Badge tone="success" label={t('billing.plans.current')} /> : null}
        {plan.is_recommended ? <Badge tone="primary" label={t('billing.plans.recommended')} testID={`recommended-${plan.code}`} /> : null}
        {plan.promo_label ? <Badge tone="accent" label={plan.promo_label} testID={`promo-${plan.code}`} /> : null}
      </View>
      {plan.description ? <Text variant="small">{plan.description}</Text> : null}
      <View style={styles.price}>
        <Text variant="title" testID={`plan-price-${plan.code}`}>
          {plan.is_free ? t('billing.plans.free') : money(plan.payable_minor)}
        </Text>
        <Text variant="small">
          {t(`billing.cycles.${plan.billing_cycle}`)} · {days ? t('billing.plans.days', { count: days }) : t('billing.plans.months', { count: plan.duration_months })}
        </Text>
        <View style={s.wrapRow}>
          {plan.discount_percent > 0 ? <Badge tone="accent" label={t('billing.plans.discount', { percent: plan.discount_percent })} /> : null}
          {fixed > 0 ? <Badge tone="accent" label={t('billing.plans.fixedDiscount', { amount: money(fixed) })} /> : null}
          {plan.tax_minor > 0 ? <Text variant="caption">{t('billing.plans.taxIncluded', { amount: money(plan.tax_minor) })}</Text> : null}
        </View>
        {plan.trial_eligible && (plan.trial_days ?? 0) > 0 ? <Text variant="caption">{t('billing.plans.planTrial', { count: plan.trial_days ?? 0 })}</Text> : null}
      </View>
      <FeatureRows features={plan.features} limits={plan.limits} />
    </Card>
  );
}

/** Feature by feature, which plan includes it; limits with each plan's value. One card per row, readable on phones. */
function Comparison({ plans, wide }: { plans: BillingPlan[]; wide: boolean }) {
  const { t } = useTranslation();
  const limitText = useLimitText();
  const limits = comparedLimits(plans).filter((key): key is PlanLimit => (PLAN_LIMITS as readonly string[]).includes(key));
  return (
    <View style={[styles.list, wide && styles.grid]} testID="plan-comparison" accessibilityLabel={t('billing.plans.caption')}>
      {PLAN_FEATURES.map((feature) => (
        <Card key={feature} style={[styles.compareCard, wide && styles.cardWide]} testID={`compare-${feature}`}>
          <Text weight="semibold">{t(`billing.features.${feature}`)}</Text>
          {plans.map((plan) => {
            const on = plan.features.includes(feature);
            return (
              <View
                key={plan.uuid}
                style={styles.compareRow}
                accessible
                accessibilityLabel={`${plan.name}: ${on ? t('billing.plans.included') : t('billing.plans.notIncluded')}`}
              >
                <Text variant="small" style={styles.flex}>
                  {plan.name}
                </Text>
                {on ? <Check size={18} color={tokens.color.successStrong} /> : <Minus size={18} color={tokens.color.muted} />}
              </View>
            );
          })}
        </Card>
      ))}
      {limits.map((limit) => (
        <Card key={limit} style={[styles.compareCard, wide && styles.cardWide]} testID={`compare-${limit}`}>
          <Text weight="semibold">{t(`billing.limits.${limit}`)}</Text>
          {plans.map((plan) => (
            <View key={plan.uuid} style={styles.compareRow}>
              <Text variant="small" style={styles.flex}>
                {plan.name}
              </Text>
              <Text variant="small" tone="default" weight="semibold">
                {limitText(limit, plan.limits[limit])}
              </Text>
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { gap: tokens.space.md },
    grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
    card: { gap: tokens.space.md },
    // Two per row on tablets: half the width minus half the gap.
    cardWide: { flexGrow: 1, flexBasis: '45%' },
    name: { minWidth: 0, flexBasis: '100%' },
    price: { gap: tokens.space.xxs },
    compareCard: { gap: tokens.space.sm },
    compareRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    flex: { flex: 1, minWidth: 0 },
  }),
);
