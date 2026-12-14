/** Display helpers for chambers (Phase 08): roles, permissions and activity text in the UI language. */
import type { TFunction } from 'i18next';

import { describeDocumentActivity } from '@/features/documents/format';
import type { DocumentActivity } from '@/features/documents/types';
import { describeActivity } from '@/features/practice/format';
import type { CaseActivity } from '@/features/practice/types';

import type { AuditEntry, MemberActivity } from './types';

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export function roleLabel(role: string | null | undefined, t: TFunction): string {
  return role ? t(`chambers.role.${role}`, { defaultValue: role }) : '';
}

export function permissionLabel(permission: string, t: TFunction): string {
  return t(`chambers.permissions.${permission}.label`, { defaultValue: permission });
}

export function permissionDescription(permission: string, t: TFunction): string {
  return t(`chambers.permissions.${permission}.description`, { defaultValue: '' });
}

type ChamberActivityLike = Pick<AuditEntry, 'type' | 'properties' | 'subject_user'> & { subject?: AuditEntry['subject'] };

/**
 * One line for a chamber audit entry. The API sends only the type, the people
 * involved and key/value properties (`{role}`, `{from, to}`, `{contact}`,
 * `{reassigned_to, counts}`), never translated text.
 */
export function describeChamberActivity(entry: ChamberActivityLike, t: TFunction): string {
  const p = entry.properties ?? {};
  const name = entry.subject_user?.name ?? str(p.name);
  const subject = entry.subject?.label ?? '';
  const role = roleLabel(str(p.role) || (entry.subject?.type === 'role' ? entry.subject.uuid : ''), t);
  const base = t(`chambers.activity.${entry.type}`, {
    defaultValue: entry.type,
    name,
    subject,
    role,
    contact: str(p.contact),
    from: roleLabel(str(p.from), t),
    to: roleLabel(str(p.to), t),
  });
  const counts = p.counts && typeof p.counts === 'object' ? (p.counts as Record<string, unknown>) : null;
  if (counts && (entry.type === 'member_removed' || entry.type === 'member_left')) {
    return `${base} · ${t('chambers.activity.reassigned', {
      cases: Number(counts.cases ?? 0),
      clients: Number(counts.clients ?? 0),
      hearings: Number(counts.hearings ?? 0),
      tasks: Number(counts.tasks ?? 0),
    })}`;
  }
  return base;
}

/** One line for a member's activity: chamber entries, case timeline or document activity (reusing their text). */
export function describeMemberActivity(item: MemberActivity, t: TFunction, language: string | undefined): string {
  if (item.source === 'case') {
    const activity = { uuid: '', type: item.type, title: str(item.properties?.title) || null, description: null, properties: item.properties ?? {}, actor: null, occurred_at: item.created_at } as CaseActivity;
    return describeActivity(activity, t, language);
  }
  if (item.source === 'document') {
    return describeDocumentActivity({ type: item.type, properties: item.properties ?? {} } as unknown as DocumentActivity, t);
  }
  return describeChamberActivity({ type: item.type as AuditEntry['type'], properties: item.properties, subject_user: item.subject_user }, t);
}
