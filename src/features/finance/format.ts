/** Display helpers for client fees, income and expenses (Phase 13). */
import type { TFunction } from 'i18next';

import type { Tone } from '@/components/ui/tones';
import { formatMoney } from '@/features/billing/format';
import type { ListParams } from '@/features/practice/queries';
import { formatDay } from '@/lib/dates';

import type { Fee, FeePaymentStatus, FinanceCategory, PeriodParams, RecentTransaction } from './types';

export { formatMoney };

export const PAYMENT_STATUS_TONES: Record<FeePaymentStatus, Tone> = {
  paid: 'success',
  partially_paid: 'warning',
  unpaid: 'neutral',
  overdue: 'danger',
};

/** What the status badge of a fee says: the payment status once issued, otherwise draft / cancelled. Only what the server sent. */
export function feeBadge(fee: Pick<Fee, 'status' | 'payment_status'>): { key: string; tone: Tone } {
  if (fee.status === 'issued' && fee.payment_status) return { key: fee.payment_status, tone: PAYMENT_STATUS_TONES[fee.payment_status] };
  return { key: fee.status, tone: 'neutral' };
}

/** Name of an income / expense category: a built-in one is translated, a custom one keeps the advocate's name. */
export function categoryLabel(category: FinanceCategory | RecentTransaction['category'], customName: string | null | undefined, t: TFunction): string {
  if (category === 'custom') return customName || t('finance.category.custom');
  return t(`finance.category.${category}`, { defaultValue: category });
}

/** "Dec 26" for a `YYYY-MM` month in the UI language. */
export function monthLabel(month: string, language: string | undefined): string {
  return formatDay(`${month}-01`, language, { month: 'short', year: '2-digit' });
}

/** "December 2026" for a `YYYY-MM` month in the UI language. */
export function monthName(month: string, language: string | undefined): string {
  return formatDay(`${month}-01`, language, { month: 'long', year: 'numeric' });
}

/** Query params of a report period: `from` / `to` only for a custom range. */
export function periodParams(params: PeriodParams): ListParams {
  return params.period === 'custom' ? { period: 'custom', from: params.from, to: params.to } : { period: params.period };
}

/**
 * A UUID (version 4) made on the device: the `request_id` of one payment
 * attempt. It is an idempotency key, not a secret; the platform's generator is
 * used when there is one.
 */
export function newRequestId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof cryptoApi?.getRandomValues === 'function') cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
