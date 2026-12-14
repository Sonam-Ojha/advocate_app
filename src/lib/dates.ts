/**
 * Calendar-date (YYYY-MM-DD) and time-of-day (HH:MM) helpers. The API sends
 * dates and times in the practice timezone without an offset, so they are
 * handled as plain values here and only turned into a local `Date` for the
 * native pickers and for display.
 */
import { intlLocale } from '@/features/dashboard/format';

const pad = (n: number) => String(n).padStart(2, '0');

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** True for a 24-hour time written as HH:MM. */
export function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** YYYY-MM-DD of a local Date. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** HH:MM of a local Date. */
export function toTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local Date (noon, so DST changes never move the day) for YYYY-MM-DD; null when invalid. */
export function fromIsoDate(value: string | null | undefined): Date | null {
  if (!value || !isIsoDate(value.slice(0, 10))) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/** Local Date on `base`'s day at HH:MM; null when invalid. */
export function fromTime(value: string | null | undefined, base: Date = new Date()): Date | null {
  if (!value || !isTime(value.slice(0, 5))) return null;
  const [h, min] = value.slice(0, 5).split(':').map(Number);
  const date = new Date(base);
  date.setHours(h, min, 0, 0);
  return date;
}

/** YYYY-MM-DD `days` after (or before, when negative) a date. */
export function addDays(value: string, days: number): string {
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** YYYY-MM-DD `months` later, clamped to the month's last day. */
export function addMonths(value: string, months: number): string {
  const [y, m, d] = value.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

/** Day of the week, Monday = 0 … Sunday = 6 (Indian courts list weeks from Monday). */
export function weekdayIndex(value: string): number {
  const [y, m, d] = value.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Monday of the week containing `value`. */
export function startOfWeek(value: string): string {
  return addDays(value, -weekdayIndex(value));
}

/** First day of the month containing `value`. */
export function startOfMonth(value: string): string {
  return `${value.slice(0, 7)}-01`;
}

/** Last day of the month containing `value`. */
export function endOfMonth(value: string): string {
  return addDays(addMonths(startOfMonth(value), 1), -1);
}

/** Every date from `from` to `to`, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** The 5–6 Monday-first weeks shown for the month containing `value`. */
export function monthGrid(value: string): string[][] {
  const first = startOfWeek(startOfMonth(value));
  const last = addDays(startOfWeek(endOfMonth(value)), 6);
  const days = daysBetween(first, last);
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

const utc = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** Formats a calendar date with Intl options in the UI language. */
export function formatDay(value: string, language: string | undefined, options: Intl.DateTimeFormatOptions): string {
  if (!isIsoDate(value)) return '';
  return new Intl.DateTimeFormat(intlLocale(language), { ...options, timeZone: 'UTC' }).format(utc(value));
}

/** "Sun, 20 Dec 2026" in the UI language (weekday, then the usual short date). */
export function formatDayWithWeekday(value: string, language: string | undefined): string {
  if (!isIsoDate(value)) return '';
  return `${formatDay(value, language, { weekday: 'short' })}, ${formatDay(value, language, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/** "10:30 am" for HH:MM in the UI language; '' when missing. */
export function formatTime(value: string | null | undefined, language: string | undefined): string {
  if (!value || !isTime(value.slice(0, 5))) return '';
  const [h, m] = value.slice(0, 5).split(':').map(Number);
  return new Intl.DateTimeFormat(intlLocale(language), { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
}

/** Short weekday names, Monday first ("Mon" … "Sun"), in the UI language. */
export function weekdayNames(language: string | undefined, style: 'short' | 'narrow' = 'short'): string[] {
  // 2024-01-01 was a Monday.
  return daysBetween('2024-01-01', '2024-01-07').map((day) => formatDay(day, language, { weekday: style }));
}
