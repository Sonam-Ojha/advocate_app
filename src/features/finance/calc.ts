/**
 * Money arithmetic for client fees (Phase 13). Everything is an integer:
 * amounts in minor units (paise), quantities and percentages in hundredths.
 * Same rules as the server's `FeeMath` (docs/NETWORK_AND_FINANCE.md §5.1):
 * line = quantity × rate, tax = (subtotal − discount) × rate, both rounded
 * half-up. The server computes the stored amounts; this is the live preview.
 */

const DECIMAL = /^\d+(\.\d{1,2})?$/;

/**
 * "1250", "1250.5" or "1250.50" → 125050 (the value × 100 as an integer).
 * Null for anything else (empty, negative, more than two decimals, letters).
 * Built from the digits, so no floating-point rounding is involved.
 */
export function parseHundredths(text: string): number | null {
  const value = text.trim();
  if (!DECIMAL.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(result) ? result : null;
}

/** A rupee amount typed by the advocate ("1500" or "1500.50") → paise; null when it is not a valid amount. */
export function parseRupees(text: string): number | null {
  return parseHundredths(text);
}

/** Paise → the text of an amount field: "1500" or "1500.50" (never a float artefact). */
export function rupeesInput(minor: number): string {
  const safe = Math.max(0, Math.round(minor));
  const paise = safe % 100;
  return paise === 0 ? String(safe / 100) : `${Math.floor(safe / 100)}.${String(paise).padStart(2, '0')}`;
}

/** Hundredths → "3" or "1.5" (quantity and tax percent fields). */
export function hundredthsInput(value: number): string {
  const safe = Math.max(0, Math.round(value));
  const rest = safe % 100;
  if (rest === 0) return String(safe / 100);
  return `${Math.floor(safe / 100)}.${String(rest).padStart(2, '0').replace(/0$/, '')}`;
}

/** A number from the API with at most two decimals (quantity 1.5, tax 18) → hundredths. */
export function toHundredths(value: number): number {
  return Math.round(value * 100);
}

/** round-half-up of `numerator / divisor` for non-negative integers. */
function divideHalfUp(numerator: number, divisor: number): number {
  return Math.floor((numerator + divisor / 2) / divisor);
}

/** One line: quantity (in hundredths) × rate (paise), rounded half-up to a whole paisa. */
export function lineAmount(quantityHundredths: number, rateMinor: number): number {
  return divideHalfUp(quantityHundredths * rateMinor, 100);
}

export interface FeeTotals {
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
}

/**
 * Totals of a fee: subtotal = Σ lines; tax = (subtotal − discount) × percent,
 * half-up; total = subtotal − discount + tax. `taxPercentHundredths` is the
 * percentage × 100 (18% = 1800).
 */
export function feeTotals(
  lines: { quantityHundredths: number; rateMinor: number }[],
  discountMinor: number,
  taxPercentHundredths: number,
): FeeTotals {
  const subtotal = lines.reduce((sum, line) => sum + lineAmount(line.quantityHundredths, line.rateMinor), 0);
  const taxable = Math.max(0, subtotal - discountMinor);
  const tax = divideHalfUp(taxable * taxPercentHundredths, 10_000);
  return { subtotal_minor: subtotal, discount_minor: discountMinor, tax_minor: tax, total_minor: subtotal - discountMinor + tax };
}
