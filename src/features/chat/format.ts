/** Display helpers for the chat (Phase 14): times, previews, system messages, presence. */
import type { TFunction } from 'i18next';

import type { AttachmentKind, MessagePreview, Presence, SystemInfo } from './types';

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Inbox time: "14:05" today, "Yesterday", the weekday this week, else the date. */
export function inboxTime(iso: string | null | undefined, language: string, t: TFunction, now: Date = new Date()): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (sameDay(date, now)) return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return t('chat.time.yesterday');
  const days = (now.getTime() - date.getTime()) / 86_400_000;
  if (days < 6) return new Intl.DateTimeFormat(language, { weekday: 'short' }).format(date);
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(date);
}

/** Time under a bubble ("14:05"). */
export function bubbleTime(iso: string | null | undefined, language: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(date);
}

/** Day separator in a conversation: "Today", "Yesterday" or the full date. */
export function dayLabel(iso: string | null | undefined, language: string, t: TFunction, now: Date = new Date()): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (sameDay(date, now)) return t('chat.time.today');
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return t('chat.time.yesterday');
  return new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export function dayKey(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** A system message in the reader's language (the server stores only the kind and names). */
export function systemText(system: SystemInfo | null | undefined, t: TFunction): string {
  if (!system) return '';
  const params = Object.fromEntries(Object.entries(system.params ?? {}).map(([key, value]) => [key, String(value ?? '')]));
  return t(`chat.system.${system.kind}`, { ...params, defaultValue: t('chat.system.unknown') });
}

export function attachmentLabel(kind: AttachmentKind | null | undefined, t: TFunction): string {
  if (kind === 'image') return t('chat.preview.photo');
  if (kind === 'audio') return t('chat.preview.voice');
  if (kind === 'document') return t('chat.preview.document');
  return '';
}

/** The last-message line of an inbox row. */
export function previewText(preview: MessagePreview | null, t: TFunction, group: boolean): string {
  if (!preview) return t('chat.preview.none');
  if (preview.deleted) return t('chat.message.deleted');
  if (preview.type === 'system') return systemText(preview.system, t);
  const text = preview.text?.trim() || attachmentLabel(preview.attachment_kind, t);
  if (preview.mine) return t('chat.preview.you', { text });
  return group && preview.sender_name ? `${preview.sender_name}: ${text}` : text;
}

/** "Online", "Last seen 14:05" / "Last seen 3 Dec", or null when hidden. */
export function presenceText(presence: Presence | null | undefined, language: string, t: TFunction, now: Date = new Date()): string | null {
  if (!presence) return null;
  if (presence.online) return t('chat.presence.online');
  if (!presence.last_seen_at) return null;
  return t('chat.presence.lastSeen', { time: inboxTime(presence.last_seen_at, language, t, now) });
}

/** "0:42" for voice messages. */
export function formatDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

/** True while the sender may still edit their message (`limits.edit_minutes`). */
export function canStillEdit(createdAt: string | null, editMinutes: number, now: number = Date.now()): boolean {
  if (!createdAt) return false;
  const sent = Date.parse(createdAt);
  return !Number.isNaN(sent) && now - sent <= editMinutes * 60_000;
}
