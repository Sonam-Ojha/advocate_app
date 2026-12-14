import type { TFunction } from 'i18next';

import type { Tone } from '@/components/ui/tones';
import { intlLocale } from '@/features/dashboard/format';

import { PLAN_FEATURES, PLAN_LIMITS, type AccessStatus, type BillingPlan, type PaymentStatus, type PlanLimit, type SubscriptionAccess } from './types';

/*
 * Shared with the website's `frontend/src/features/billing/format.ts` (same names and behaviour): formatMoney, formatDay,
 * formatCount, ACCESS_TONES, PAYMENT_TONES, accessLabelKey, BannerKind / bannerKind, failureText, comparedFeatures,
 * comparedLimits, orderedLimits, limitValue. App only: REFUND_TONES, canCancel / canUndoCancel, USAGE_GROUPS, usagePercent.
 * Left out on purpose (no purchase in the app, D9): newRequestId, refusalText; formatMonth and plansByCycle are not used here.
 */

/** "₹1,499.00" from minor units (paise) in the UI language. Same as the web helper. */
export function formatMoney(minor: number, currency: string, language: string | undefined): string {
  try {
    return new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

/** "20 Dec 2026" in the UI language (a plain date, never a countdown); empty for a missing date. */
export function formatDay(iso: string | null | undefined, language: string | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(intlLocale(language), { dateStyle: 'medium' }).format(new Date(iso));
}

/** A plain number in the UI language ("1,20,000" in Hindi / Indian grouping). */
export function formatCount(value: number, language: string | undefined): string {
  return new Intl.NumberFormat(intlLocale(language)).format(value);
}

export const ACCESS_TONES: Record<AccessStatus, Tone> = {
  complimentary: 'accent',
  free_launch: 'accent',
  trial: 'primary',
  active: 'success',
  grace: 'warning',
  pending_payment: 'warning',
  expired: 'danger',
  cancelled: 'danger',
  suspended: 'danger',
  refunded: 'danger',
  none: 'neutral',
};

export const PAYMENT_TONES: Record<PaymentStatus, Tone> = {
  created: 'warning',
  pending: 'warning',
  paid: 'success',
  failed: 'danger',
  cancelled: 'neutral',
  refunded: 'neutral',
  partially_refunded: 'neutral',
};

export const REFUND_TONES: Record<string, Tone> = {
  requested: 'warning',
  pending: 'warning',
  succeeded: 'success',
  failed: 'danger',
};

/** Translation key suffix for an access state ("complimentary_lifetime" for lifetime access). */
export function accessLabelKey(access: Pick<SubscriptionAccess, 'status' | 'complimentary'>): string {
  return access.status === 'complimentary' ? `complimentary_${access.complimentary?.type ?? 'temporary'}` : access.status;
}

/** Statuses with a running period the advocate may stop renewing (and undo that before it ends). */
export function canCancel(access: SubscriptionAccess | null | undefined): boolean {
  if (!access || access.cancel_at_period_end) return false;
  return (access.status === 'active' || access.status === 'trial') && Boolean(access.ends_at);
}

export function canUndoCancel(access: SubscriptionAccess | null | undefined): boolean {
  return Boolean(access?.cancel_at_period_end) && (access?.status === 'active' || access?.status === 'trial');
}

/** What the banner should say, or null when nothing needs the advocate's attention (same rules as the website). */
export type BannerKind = 'read_only' | 'suspended' | 'grace' | 'expiring' | 'trial_expiring' | 'cancelling' | 'free_launch_ending';

/**
 * Only states that need an action or a decision are shown, and only near the date (the server's `renewal_due`
 * follows the reminder days): never a banner for a running subscription, complimentary access or while
 * enforcement is off. Free launch shows the advance notice of a scheduled paid-mode date only. Factual only:
 * no countdown timers, no urgency wording, and in the app never a purchase prompt (D9).
 */
export function bannerKind(access: SubscriptionAccess | null | undefined): BannerKind | null {
  if (!access) return null;
  if (access.status === 'free_launch') {
    return access.free_launch?.paid_mode_starts_at && access.renewal_due ? 'free_launch_ending' : null;
  }
  if (!access.enforced || access.status === 'complimentary') return null;
  if (access.status === 'suspended') return 'suspended';
  if (access.mode === 'read_only') return 'read_only';
  if (access.status === 'grace') return 'grace';
  if (!access.renewal_due) return null;
  if (access.status === 'trial') return 'trial_expiring';
  if (access.status !== 'active') return null;
  return access.cancel_at_period_end ? 'cancelling' : 'expiring';
}

/** Known failure codes are explained; anything else gets the general wording. */
export function failureText(code: string | null, t: (key: string) => string, exists: (key: string) => boolean): string {
  const key = `billing.failure.${code ?? 'unknown'}`;
  return exists(key) ? t(key) : t('billing.failure.unknown');
}

/** Keys in display order: the known ones first, then any other key the server sent. */
function ordered(known: readonly string[], present: Set<string>): string[] {
  return [...known.filter((key) => present.has(key)), ...[...present].filter((key) => !known.includes(key))];
}

/** Features any of the plans includes (rows of the comparison). */
export function comparedFeatures(plans: BillingPlan[]): string[] {
  return ordered(PLAN_FEATURES, new Set(plans.flatMap((plan) => plan.features as string[])));
}

/** Limits any of the plans sets (rows of the comparison). */
export function comparedLimits(plans: BillingPlan[]): string[] {
  return ordered(PLAN_LIMITS, new Set(plans.flatMap((plan) => Object.keys(plan.limits))));
}

/** Limits in display order for one set of limit keys. */
export function orderedLimits(keys: string[]): string[] {
  return ordered(PLAN_LIMITS, new Set(keys));
}

/** A limit value: "Unlimited", a size or a plain number. */
export function limitValue(key: string, value: number | null | undefined, t: TFunction, language: string | undefined): string {
  if (value === null || value === undefined) return t('billing.limits.unlimited');
  if (key === 'storage_mb' || key === 'upload_mb') return t('billing.usage.mb', { value: formatCount(value, language) });
  return formatCount(value, language);
}

/** Usage groups of the usage screen (app only). */
export const USAGE_GROUPS: { key: 'practice' | 'ai' | 'team'; limits: PlanLimit[] }[] = [
  { key: 'practice', limits: ['active_cases', 'clients', 'storage_mb', 'upload_mb'] },
  { key: 'ai', limits: ['ai_daily_requests', 'ai_monthly_requests', 'ai_monthly_tokens'] },
  { key: 'team', limits: ['chamber_members', 'junior_advocates', 'groups', 'case_referrals_monthly'] },
];

/** Share of a limit used, 0–100 (null when there is no limit or nothing is counted). */
export function usagePercent(used: number | null, limit: number | null): number | null {
  if (used === null || limit === null) return null;
  if (limit <= 0) return 100;
  return Math.min(100, Math.round((used / limit) * 100));
}
