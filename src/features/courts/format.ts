/** Court tracker labels and tones (Phase 12). Same rules as the web copy (frontend/src/features/courts/format.ts). */
import type { TFunction } from 'i18next';

import type { Tone } from '@/components/ui';
import { intlLocale } from '@/features/dashboard/format';

import type { BoardPosition, Court, CourtDataSource, Courtroom, CourtroomStatus, CourtroomUpdate } from './types';

/** Badge colour of a source: official data stands out; community and manual stay neutral; sandbox warns. */
export const sourceTone: Record<CourtDataSource, Tone> = {
  official: 'success',
  sandbox: 'warning',
  manual: 'neutral',
  community: 'accent',
};

export const statusTone: Record<CourtroomStatus, Tone> = {
  in_progress: 'success',
  break: 'warning',
  risen: 'neutral',
  not_sitting: 'neutral',
};

export const positionTone: Record<BoardPosition, Tone> = {
  now: 'danger',
  approaching: 'warning',
  waiting: 'primary',
  passed: 'neutral',
  unknown: 'neutral',
};

/** "Delhi High Court, New Delhi" */
export function courtLabel(court: Pick<Court, 'name' | 'city'>): string {
  return [court.name, court.city].filter(Boolean).join(', ');
}

/** "Court No. 5 · Delhi High Court, New Delhi" */
export function roomLabel(room: Courtroom): string {
  return `${room.name} · ${courtLabel(room.court)}`;
}

/** "Item 12", "Item 12 · W.P.(C) 1234/2024" or just the case number; '' when the room is not hearing an item. */
export function describeItem(update: Pick<CourtroomUpdate, 'status' | 'item_number' | 'case_reference'>, t: TFunction): string {
  if (update.status !== 'in_progress') return '';
  return [update.item_number !== null ? t('courts.board.item', { number: update.item_number }) : null, update.case_reference].filter(Boolean).join(' · ');
}

/** "10:42 am" for an ISO timestamp, in the phone's own time zone. */
export function formatClock(iso: string | null, language: string | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(intlLocale(language), { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

/** "just now", "5 min ago", "2 h ago" for a report time. */
export function formatAgo(iso: string | null, t: TFunction, now: number = Date.now()): string {
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return t('courts.board.justNow');
  if (minutes < 60) return t('courts.board.minutesAgo', { count: minutes });
  return t('courts.board.hoursAgo', { count: Math.floor(minutes / 60) });
}

/** "Being heard now", "3 items ahead", … for one of my matters on the board. */
export function describePosition(state: BoardPosition, ahead: number | null, t: TFunction): string {
  if ((state === 'approaching' || state === 'waiting') && ahead !== null) return t('courts.position.ahead', { count: ahead });
  return t(`courts.position.${state}`);
}

/** Translated provider failure (meta.provider_error of a refused refresh, or a stored sync error). */
export function describeProviderError(code: string | null | undefined, t: TFunction): string {
  return code ? t(`courts.providerErrors.${code}`, { defaultValue: t('courts.providerErrors.provider_error') }) : '';
}
