import { Link } from 'expo-router';
import { Check, Minus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Notice } from '@/components/ui';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ACCESS_TONES, PAYMENT_TONES, REFUND_TONES, accessLabelKey, bannerKind, formatCount, formatDay, limitValue, usagePercent, type BannerKind } from './format';
import { useSubscriptionAccess } from './queries';
import { billingRoutes } from './routes';
import { PLAN_FEATURES, PLAN_LIMITS, type BillingPayment, type PlanFeature, type PlanLimit, type SubscriptionAccess } from './types';

export function AccessBadge({ access }: { access: Pick<SubscriptionAccess, 'status' | 'complimentary'> }) {
  const { t } = useTranslation();
  return <Badge tone={ACCESS_TONES[access.status] ?? 'neutral'} label={t(`billing.status.${accessLabelKey(access)}`, { defaultValue: access.status })} testID="access-badge" />;
}

export function PaymentStatusBadge({ payment }: { payment: Pick<BillingPayment, 'status'> }) {
  const { t } = useTranslation();
  return <Badge tone={PAYMENT_TONES[payment.status] ?? 'neutral'} label={t(`billing.paymentStatus.${payment.status}`, { defaultValue: payment.status })} testID="payment-status" />;
}

export function RefundStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={REFUND_TONES[status] ?? 'neutral'} label={t(`billing.refundStatus.${status}`, { defaultValue: status })} />;
}

/** "200", "500 MB", "1,00,000" — a limit value in its unit; "Unlimited" for null. */
export function useLimitText() {
  const { t, i18n } = useTranslation();
  return (limit: PlanLimit, value: number | null | undefined): string => limitValue(limit, value, t, i18n.language);
}

/**
 * Premium features (included or not) and usage limits of a plan or of the current access. Limits are listed as the
 * server sends them (a missing key is not guessed).
 */
export function FeatureRows({ features, limits }: { features: PlanFeature[]; limits: Partial<Record<PlanLimit, number | null>> }) {
  const { t } = useTranslation();
  const limitText = useLimitText();
  return (
    <View style={styles.rows}>
      {PLAN_FEATURES.map((feature) => {
        const on = features.includes(feature);
        return (
          <View
            key={feature}
            style={styles.row}
            accessible
            accessibilityLabel={`${t(`billing.features.${feature}`)}: ${on ? t('billing.plans.included') : t('billing.plans.notIncluded')}`}
            testID={`feature-${feature}-${on ? 'on' : 'off'}`}
          >
            <Text variant="small" tone={on ? 'default' : 'muted'} style={styles.flex}>
              {t(`billing.features.${feature}`)}
            </Text>
            {on ? <Check size={18} color={tokens.color.successStrong} /> : <Minus size={18} color={tokens.color.muted} />}
          </View>
        );
      })}
      {PLAN_LIMITS.filter((limit) => Object.prototype.hasOwnProperty.call(limits, limit)).map((limit) => (
        <View key={limit} style={styles.row} testID={`limit-${limit}`}>
          <Text variant="small" style={styles.flex}>
            {t(`billing.limits.${limit}`)}
          </Text>
          <Text variant="small" tone="default" weight="semibold">
            {limitText(limit, limits[limit])}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** One limit: used of limit, what is left, and an accessible progress bar ("Unlimited" without a bar). */
export function UsageMeter({ limit, used, allowed, remaining }: { limit: PlanLimit; used: number | null; allowed: number | null; remaining: number | null }) {
  const { t, i18n } = useTranslation();
  const limitText = useLimitText();
  const label = t(`billing.limits.${limit}`);
  const percent = usagePercent(used, allowed);
  const size = limit === 'storage_mb' || limit === 'upload_mb';
  const count = (value: number) => (size ? t('billing.usage.mb', { value: formatCount(value, i18n.language) }) : formatCount(value, i18n.language));
  const text =
    limit === 'upload_mb'
      ? t('billing.usage.uploadMax', { value: limitText(limit, allowed) })
      : allowed === null
        ? used === null
          ? t('billing.limits.unlimited')
          : t('billing.usage.usedUnlimited', { used: count(used) })
        : t('billing.usage.usedOf', { used: count(used ?? 0), limit: count(allowed) });
  return (
    <View style={styles.meter} testID={`usage-${limit}`}>
      <View style={styles.row}>
        <Text variant="label" style={styles.flex}>
          {label}
        </Text>
        <Text variant="small" tone="default" weight="semibold">
          {text}
        </Text>
      </View>
      {percent !== null && limit !== 'upload_mb' ? (
        <View
          style={styles.track}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: 100, now: percent, text }}
          testID={`usage-bar-${limit}`}
        >
          <View style={[styles.fill, percent >= 100 && styles.fillFull, { width: `${percent}%` }]} />
        </View>
      ) : null}
      {allowed === null && limit !== 'upload_mb' ? (
        <Badge tone="success" label={t('billing.limits.unlimited')} testID={`usage-unlimited-${limit}`} style={styles.alignStart} />
      ) : null}
      {remaining !== null && limit !== 'upload_mb' ? <Text variant="caption">{t('billing.usage.remaining', { value: count(remaining) })}</Text> : null}
    </View>
  );
}

const BANNER_TONES: Record<BannerKind, 'info' | 'warning' | 'danger'> = {
  read_only: 'danger',
  suspended: 'danger',
  grace: 'warning',
  cancelling: 'info',
  expiring: 'info',
  trial_expiring: 'info',
  free_launch_ending: 'info',
};

function useBannerMessage(access: SubscriptionAccess, kind: BannerKind): string {
  const { t, i18n } = useTranslation();
  const date = formatDay(access.ends_at, i18n.language);
  const days = access.days_left ?? 0;
  const when = days <= 0 ? 'today' : 'days';
  switch (kind) {
    case 'read_only':
      if (access.status === 'none') return t('billing.banner.readOnlyNone');
      if (access.status === 'cancelled') return t('billing.banner.readOnlyCancelled', { date });
      if (access.status === 'refunded') return t('billing.banner.readOnlyRefunded');
      if (access.status === 'pending_payment') return t('billing.banner.readOnlyPending');
      return t('billing.banner.readOnly', { date });
    case 'suspended':
      return t('billing.banner.suspended');
    case 'grace':
      return t('billing.banner.grace', { date, until: formatDay(access.grace_ends_at, i18n.language) });
    case 'cancelling':
      return t('billing.banner.cancelling', { date });
    case 'free_launch_ending':
      return t('billing.banner.freeLaunch', { date: formatDay(access.free_launch?.paid_mode_starts_at, i18n.language) });
    case 'trial_expiring':
      return t(`billing.banner.trialExpiring.${when}`, { count: days, date });
    default:
      return t(`billing.banner.expiring.${when}`, { count: days, date });
  }
}

/**
 * Banner for advocates (Phase 11, Phase 17): read-only mode, suspension, the grace period, a cancelled renewal, an
 * approaching end and the end of the free launch. Rendered by `Screen`, so it is on every advocate screen (the
 * subscription screens opt out). Nothing is shown while enforcement is off, during valid complimentary access, or when
 * nothing is about to change. Plain dates, no countdown and no purchase prompt (D9): the action only opens the
 * subscription screen. The server enforces access; this only explains it.
 */
export function SubscriptionBanner() {
  const { access } = useSubscriptionAccess();
  const kind = bannerKind(access);
  if (!access || !kind) return null;
  return <Banner access={access} kind={kind} />;
}

function Banner({ access, kind }: { access: SubscriptionAccess; kind: BannerKind }) {
  const { t } = useTranslation();
  const message = useBannerMessage(access, kind);
  return (
    <View style={styles.banner} testID={`subscription-banner-${kind}`}>
      <Notice tone={BANNER_TONES[kind]} title={t(`billing.banner.title.${kind}`)} message={message} />
      <Link href={billingRoutes.home} asChild>
        <Button title={t('billing.actions.viewSubscription')} variant="secondary" size="sm" style={styles.alignStart} testID="subscription-banner-action" />
      </Link>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rows: { gap: tokens.space.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    flex: { flex: 1, minWidth: 0 },
    banner: { gap: tokens.space.sm },
    alignStart: { alignSelf: 'flex-start' },
    meter: { gap: tokens.space.xs },
    track: { height: 8, borderRadius: tokens.radius.pill, backgroundColor: tokens.color.surfaceMuted, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: tokens.radius.pill, backgroundColor: tokens.color.primary },
    fillFull: { backgroundColor: tokens.color.danger },
  }),
);
