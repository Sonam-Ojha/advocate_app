import { Link, Stack } from 'expo-router';
import { BarChart3, Download, LayoutList, ReceiptText, RotateCcw, Sparkles, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, ConfirmDialog, Notice, useToast } from '@/components/ui';
import { formError } from '@/features/auth/formErrors';
import { DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { AccessBadge, FeatureRows } from '../components';
import { canCancel, canUndoCancel, formatDay } from '../format';
import { useExportData, usePlans, useSubscription, useSubscriptionAction, type SubscriptionAction } from '../queries';
import { billingRoutes } from '../routes';
import type { AccessStatus, BillingPlan, PlansResponse, SubscriptionAccess, SubscriptionResponse } from '../types';

/** One sentence that says what the current state means for the advocate. Plain dates; never a purchase prompt (D9). */
function useStatusText(access: SubscriptionAccess | null | undefined): string {
  const { t, i18n } = useTranslation();
  if (!access) return '';
  const date = formatDay(access.ends_at, i18n.language);
  if (access.status === 'complimentary') {
    const plan = access.complimentary?.plan?.name;
    if (access.complimentary?.type === 'lifetime') {
      return plan ? t('billing.overview.complimentaryLifetimePlan', { plan }) : t('billing.overview.complimentaryLifetime');
    }
    const until = formatDay(access.complimentary?.expires_at, i18n.language);
    return plan ? t('billing.overview.complimentaryTemporaryPlan', { plan, date: until }) : t('billing.overview.complimentaryTemporary', { date: until });
  }
  if (access.status === 'free_launch') {
    const ends = access.free_launch?.paid_mode_starts_at;
    return ends ? t('billing.overview.freeLaunchEnds', { date: formatDay(ends, i18n.language) }) : t('billing.overview.freeLaunch');
  }
  if (!access.enforced) return t('billing.overview.notEnforced');
  switch (access.status) {
    case 'trial':
      return access.cancel_at_period_end ? t('billing.overview.trialCancelled', { date }) : t('billing.overview.trial', { date });
    case 'active':
      return access.cancel_at_period_end ? t('billing.overview.cancelling', { date }) : t('billing.overview.active', { date });
    case 'grace':
      return t('billing.overview.grace', { date, until: formatDay(access.grace_ends_at, i18n.language) });
    case 'expired':
      return t('billing.overview.expired', { date });
    case 'cancelled':
      return t('billing.overview.cancelled', { date });
    case 'suspended':
      return t('billing.overview.suspended');
    case 'refunded':
      return t('billing.overview.refunded');
    case 'pending_payment':
      return t('billing.overview.pendingPayment');
    default:
      return t('billing.overview.none');
  }
}

/** States in which an advocate has no running period and may take a free plan or a first trial. */
const OPEN_STATES: AccessStatus[] = ['none', 'expired', 'cancelled', 'refunded'];

/** Settings → Subscription: status, the free actions, what is included, and the data export (Phase 11, Phase 17). */
export function SubscriptionScreen() {
  const { t } = useTranslation();
  const layout = useDeviceLayout();
  const subscription = useSubscription();
  const plans = usePlans();
  const access = subscription.data?.access ?? null;
  const wide = layout.columns > 1;

  const status = access ? <StatusSection access={access} wide={wide} /> : null;
  const manage = access && subscription.data ? <ManageSection access={access} data={subscription.data} plans={plans.data} wide={wide} /> : null;
  const included = access ? (
    <Section title={t('billing.overview.included')} testID="subscription-features">
      <FeatureRows features={access.mode === 'full' ? access.features : []} limits={access.limits} />
    </Section>
  ) : null;

  return (
    <Screen testID="subscription-screen" subscriptionBanner={false} refreshing={subscription.isRefetching} onRefresh={() => void subscription.refetch()}>
      <Stack.Screen options={{ title: t('billing.title') }} />
      <Text variant="small">{t('billing.description')}</Text>
      <QueryState isPending={subscription.isPending} isError={subscription.isError} error={subscription.error} retrying={subscription.isFetching} skeleton="detail" onRetry={() => void subscription.refetch()} />
      {wide ? (
        <View style={styles.row} testID="subscription-columns">
          <View style={styles.half}>
            {status}
            {manage}
          </View>
          <View style={styles.half}>
            {included}
            <ExportSection />
          </View>
        </View>
      ) : (
        <>
          {status}
          {manage}
          {included}
          <ExportSection />
        </>
      )}
    </Screen>
  );
}

function StatusSection({ access, wide }: { access: SubscriptionAccess; wide: boolean }) {
  const { t, i18n } = useTranslation();
  const text = useStatusText(access);
  const lifetime = access.status === 'complimentary' && access.complimentary?.type === 'lifetime';
  const complimentary = access.status === 'complimentary';
  const freeLaunch = access.status === 'free_launch';
  const scheduled = access.scheduled_change;

  const dates = complimentary
    ? [{ label: t('billing.overview.validUntil'), value: access.complimentary?.expires_at ? formatDay(access.complimentary.expires_at, i18n.language) : t('billing.overview.forever') }]
    : freeLaunch
      ? [{ label: t('billing.overview.freeLaunchUntil'), value: formatDay(access.free_launch?.paid_mode_starts_at, i18n.language) }]
      : [
          {
            label: access.status === 'trial' ? t('billing.overview.trialEnds') : access.cancel_at_period_end ? t('billing.overview.accessUntil') : t('billing.overview.endsOn'),
            value: formatDay(access.ends_at, i18n.language),
          },
          { label: t('billing.overview.graceEnds'), value: formatDay(access.grace_ends_at, i18n.language) },
        ];

  return (
    <Section title={t('billing.overview.title')} testID="subscription-status">
      <View style={s.gap}>
        <AccessBadge access={access} />
        <Text testID="subscription-status-text">{text}</Text>
        {access.status === 'suspended' ? (
          <Notice tone="danger" title={t('billing.suspended.title')} message={t('billing.suspended.body')} testID="suspended-notice" />
        ) : access.mode === 'read_only' ? (
          <Notice tone="danger" title={t('billing.readOnly.title')} message={t('billing.readOnly.body')} testID="read-only-notice" />
        ) : null}
        {scheduled?.plan ? (
          <Notice message={t('billing.overview.scheduledChange', { plan: scheduled.plan.name, date: formatDay(scheduled.at, i18n.language) })} testID="scheduled-change" />
        ) : null}
        <DetailRows
          items={[
            { label: t('billing.overview.plan'), value: access.plan ? `${access.plan.name} · ${t(`billing.cycles.${access.plan.billing_cycle}`)}` : t('billing.overview.noPlan') },
            ...(complimentary ? [{ label: t('billing.overview.entitlement'), value: access.complimentary?.plan?.name ?? t('billing.overview.allFeatures') }] : []),
            { label: t('billing.overview.mode'), value: t(`billing.mode.${access.mode}`) },
            ...dates,
          ]}
        />
        {lifetime ? null : (
          <Link href={billingRoutes.plans} asChild>
            <Button title={t('billing.actions.viewPlans')} variant="secondary" icon={LayoutList} block={!wide} testID="open-plans" />
          </Link>
        )}
        <Link href={billingRoutes.usage} asChild>
          <Button title={t('billing.usage.open')} variant="secondary" icon={BarChart3} block={!wide} testID="open-usage" />
        </Link>
        <Link href={billingRoutes.history()} asChild>
          <Button title={t('billing.history.open')} variant="secondary" icon={ReceiptText} block={!wide} testID="open-history" />
        </Link>
      </View>
    </Section>
  );
}

/**
 * The free subscription actions (no payment in any of them): a first free trial, a free plan, cancelling renewal and
 * undoing that. Plan changes and purchases are not in the app (D9); a neutral line says so.
 */
function ManageSection({ access, data, plans, wide }: { access: SubscriptionAccess; data: SubscriptionResponse; plans: PlansResponse | undefined; wide: boolean }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const action = useSubscriptionAction();
  const [confirming, setConfirming] = useState(false);
  const error = action.isError ? formError(action.error, t('auth.genericError'), t('auth.networkError')) : null;

  const open = access.enforced && OPEN_STATES.includes(access.status);
  const trialDays = plans?.trial_days ?? 0;
  const showTrial = open && !plans?.free_launch && trialDays > 0 && data.subscription === null;
  const freePlans: BillingPlan[] = open ? (plans?.plans ?? []).filter((plan) => plan.is_free && plan.uuid !== access.plan?.uuid) : [];
  const cancel = canCancel(access) && access.enforced;
  const undo = canUndoCancel(access);
  const lifetime = access.status === 'complimentary' && access.complimentary?.type === 'lifetime';

  const run = (kind: SubscriptionAction, done: string, plan?: string) =>
    action.mutate(
      { action: kind, plan },
      {
        onSuccess: () => {
          setConfirming(false);
          toast.show({ message: done, tone: 'success' });
        },
        onError: () => setConfirming(false),
      },
    );
  const pending = (kind: SubscriptionAction, plan?: string) => action.isPending && action.variables?.action === kind && action.variables?.plan === plan;
  const date = formatDay(access.ends_at, i18n.language);

  return (
    <Section title={t('billing.manage.title')} testID="subscription-manage">
      <View style={s.gap}>
        {error ? <Notice tone="danger" message={error} testID="manage-error" /> : null}
        {showTrial ? (
          <View style={s.gap} testID="trial-offer">
            <Text variant="small">{t('billing.manage.trialOffer', { count: trialDays })}</Text>
            <Button
              title={t('billing.manage.startTrial')}
              icon={Sparkles}
              loading={pending('trial')}
              disabled={action.isPending}
              onPress={() => run('trial', t('billing.manage.trialStarted'))}
              block={!wide}
              testID="start-trial"
            />
          </View>
        ) : null}
        {freePlans.map((plan) => (
          <View key={plan.uuid} style={s.gap} testID={`free-plan-${plan.code}`}>
            <Text variant="small">{t('billing.manage.freePlanOffer', { plan: plan.name })}</Text>
            <Button
              title={t('billing.manage.activateFree', { plan: plan.name })}
              variant="secondary"
              loading={pending('free_plan', plan.uuid)}
              disabled={action.isPending}
              onPress={() => run('free_plan', t('billing.manage.freePlanActivated', { plan: plan.name }), plan.uuid)}
              block={!wide}
              testID={`activate-free-${plan.code}`}
            />
          </View>
        ))}
        {undo ? (
          <View style={s.gap} testID="cancel-pending">
            <Notice title={t('billing.manage.cancelledTitle')} message={t('billing.manage.cancelledBody', { date })} />
            <Button
              title={t('billing.manage.undoCancel')}
              icon={RotateCcw}
              loading={pending('undo_cancel')}
              disabled={action.isPending}
              onPress={() => run('undo_cancel', t('billing.manage.cancelUndone'))}
              block={!wide}
              testID="undo-cancel"
            />
          </View>
        ) : null}
        {cancel ? (
          <Button
            title={t('billing.manage.cancel')}
            variant="ghost"
            icon={XCircle}
            disabled={action.isPending}
            onPress={() => setConfirming(true)}
            block={!wide}
            testID="cancel-subscription"
          />
        ) : null}
        {lifetime ? null : (
          <Text variant="caption" testID="plan-changes-note">
            {t('billing.manage.planChangesNote')}
          </Text>
        )}
      </View>
      <ConfirmDialog
        visible={confirming}
        title={t('billing.manage.cancelTitle')}
        message={t('billing.manage.cancelExplain', { date })}
        confirmLabel={t('billing.manage.cancelConfirm')}
        cancelLabel={t('billing.manage.keep')}
        destructive
        loading={pending('cancel')}
        onConfirm={() => run('cancel', t('billing.manage.cancelDone', { date }))}
        onCancel={() => setConfirming(false)}
        testID="cancel-dialog"
      />
    </Section>
  );
}

/** The advocate's own data as a file; always available, also in read-only mode. */
function ExportSection() {
  const { t } = useTranslation();
  const wide = useDeviceLayout().columns > 1;
  const exportData = useExportData();
  const error = exportData.isError ? (formError(exportData.error, t('billing.export.failed'), t('auth.networkError')) ?? t('billing.export.failed')) : null;
  return (
    <Section title={t('billing.export.title')} description={t('billing.export.description')} testID="subscription-export">
      <View style={s.gap}>
        {error ? <Notice tone="danger" message={error} /> : null}
        {exportData.isSuccess ? <Notice tone="success" message={t('billing.export.done')} /> : null}
        <Button title={t('billing.export.action')} variant="secondary" icon={Download} loading={exportData.isPending} onPress={() => exportData.mutate()} block={!wide} testID="export-data" />
      </View>
    </Section>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
    half: { flex: 1, minWidth: 0, gap: tokens.space.md },
  }),
);
