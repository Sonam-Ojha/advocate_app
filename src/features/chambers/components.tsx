import { Check, Repeat, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice, type Tone } from '@/components/ui';
import { formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, LinkRow } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { dismissPracticeLost, usePracticeSelection } from '@/lib/api/practiceSelection';
import { tokens } from '@/theme/tokens';

import { roleLabel } from './format';
import { useCurrentPractice, useRespondToInvitation, useSwitchPractice } from './queries';
import { chamberRoutes } from './routes';
import type { ChamberInvitation, ChamberInvitationStatus, Workload } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

// Same tones as the website (frontend/src/features/chambers/components.tsx); keep in sync.
const ROLE_TONE: Record<string, Tone> = { owner: 'primary', admin: 'primary', senior_advocate: 'accent', advocate: 'success', junior_advocate: 'neutral', staff: 'neutral' };
const STATUS_TONE: Record<ChamberInvitationStatus, Tone> = { pending: 'primary', accepted: 'success', rejected: 'neutral', cancelled: 'neutral', expired: 'warning' };

export function RoleBadge({ role, testID }: { role: string; testID?: string }) {
  const { t } = useTranslation();
  return <Badge tone={ROLE_TONE[role] ?? 'neutral'} label={roleLabel(role, t)} testID={testID} />;
}

export function InvitationStatusBadge({ status }: { status: ChamberInvitationStatus }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'} label={t(`chambers.invitationStatus.${status}`, { defaultValue: status })} />;
}

/**
 * Which practice the advocate works in (independent practice or a chamber).
 * Shown only when there is more than one; switching drops the previous
 * practice's data and opens the dashboard.
 */
export function PracticeSwitcher() {
  const { t } = useTranslation();
  const { practice, practices } = useCurrentPractice();
  const switchPractice = useSwitchPractice();
  if (practices.length <= 1 || !practice) return null;
  return (
    <Card padding="lg" testID="practice-switcher">
      <View style={styles.header}>
        <Repeat size={18} color={c.primary} />
        <View style={styles.flex}>
          <Text variant="label" weight="semibold" accessibilityRole="header">
            {t('chambers.switcher.title')}
          </Text>
          <Text variant="small">{t('chambers.switcher.description')}</Text>
        </View>
      </View>
      <ChoiceChips<string>
        label={t('chambers.switcher.label')}
        value={practice.uuid}
        onChange={switchPractice}
        hint={t('chambers.switcher.current', { name: practice.name, role: roleLabel(practice.role, t) })}
        options={practices.map((item) => ({ value: item.uuid, label: item.type === 'individual_practice' ? t('chambers.switcher.independent', { name: item.name }) : item.name }))}
      />
    </Card>
  );
}

/** Shown once after the API refused the remembered practice (removed from a chamber, chamber suspended…). */
export function PracticeLostNotice() {
  const { t } = useTranslation();
  const { lost } = usePracticeSelection();
  if (!lost) return null;
  return (
    <View style={styles.gap} testID="practice-unavailable-notice">
      <Notice tone="warning" message={t('chambers.errors.practiceUnavailable')} />
      <Button title={t('chambers.dismiss')} variant="ghost" size="sm" onPress={dismissPracticeLost} />
    </View>
  );
}

/** An invitation to join a chamber, with Accept / Reject (Chambers screen and dashboard widget). */
export function InvitationOffer({
  invitation,
  compact = false,
}: {
  invitation: Pick<ChamberInvitation, 'uuid' | 'chamber' | 'expires_at'> & Partial<Pick<ChamberInvitation, 'invited_by' | 'message'>> & { role: string };
  compact?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const respond = useRespondToInvitation();
  const message = formError(respond.error, t('practice.saveError'), t('auth.networkError'));
  const pending = (accept: boolean) => respond.isPending && respond.variables?.accept === accept;
  return (
    <View style={[styles.offer, !compact && styles.offerCard]} testID={`chamber-invitation-${invitation.uuid}`}>
      <Text weight="semibold">{invitation.chamber.name}</Text>
      <Text variant="small">
        {[
          t('chambers.invitations.asRole', { role: roleLabel(invitation.role, t) }),
          invitation.invited_by ? t('chambers.invitations.invitedBy', { name: invitation.invited_by.name }) : null,
          invitation.expires_at ? t('chambers.invitations.expires', { date: formatDate(invitation.expires_at, i18n.language) }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {invitation.message ? <Text variant="small" tone="default">{`“${invitation.message}”`}</Text> : null}
      {message ? <Notice tone="danger" message={message} /> : null}
      {respond.isSuccess && respond.variables?.accept ? <Notice tone="success" message={t('chambers.invitations.joined', { name: invitation.chamber.name })} /> : null}
      <View style={styles.actions}>
        <Button
          title={t('chambers.invitations.accept')}
          size="sm"
          icon={Check}
          loading={pending(true)}
          disabled={respond.isPending}
          onPress={() => respond.mutate({ uuid: invitation.uuid, accept: true })}
          testID={`accept-${invitation.uuid}`}
        />
        <Button
          title={t('chambers.invitations.reject')}
          size="sm"
          variant="secondary"
          icon={X}
          loading={pending(false)}
          disabled={respond.isPending}
          onPress={() => respond.mutate({ uuid: invitation.uuid, accept: false })}
          testID={`reject-${invitation.uuid}`}
        />
      </View>
    </View>
  );
}

/** Real counts from the API; a zero is a real zero. */
export function StatGrid({ items, testID }: { items: { key: string; label: string; value: number; danger?: boolean }[]; testID?: string }) {
  return (
    <View style={styles.grid} testID={testID}>
      {items.map((item) => (
        <View key={item.key} style={styles.stat} accessible accessibilityLabel={`${item.label}: ${item.value}`} testID={`stat-${item.key}`}>
          <Text variant="caption">{item.label}</Text>
          <Text variant="heading" tone={item.danger && item.value > 0 ? 'danger' : 'default'}>
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Member workload rows; each opens the member's detail screen. */
export function WorkloadList({ chamberUuid, items }: { chamberUuid: string; items: (Omit<Workload, 'role'> & { role: string })[] }) {
  const { t, i18n } = useTranslation();
  if (items.length === 0) return <Text variant="small">{t('chambers.workload.empty')}</Text>;
  return (
    <Card padding="none" style={styles.list} testID="chamber-workload">
      {items.map((row, index) => (
        <LinkRow key={row.user.uuid} href={chamberRoutes.member(chamberUuid, row.user.uuid)} first={index === 0} label={row.user.name} testID={`workload-${row.user.uuid}`}>
          <View style={styles.rowTitle}>
            <Text weight="semibold" style={styles.flex}>
              {row.user.name}
            </Text>
            <RoleBadge role={row.role} />
          </View>
          <Text variant="small">
            {[
              t('chambers.workload.activeCases', { count: row.active_cases }),
              t('chambers.workload.hearings', { count: row.hearings_next_7_days }),
              t('chambers.workload.openTasks', { count: row.open_tasks }),
              t('chambers.workload.documents', { count: row.documents_30_days }),
            ].join(' · ')}
          </Text>
          {row.overdue_hearings > 0 || row.overdue_tasks > 0 ? (
            <Text variant="small" tone="danger">
              {t('chambers.workload.overdue', { hearings: row.overdue_hearings, tasks: row.overdue_tasks })}
            </Text>
          ) : null}
          <Text variant="caption">
            {row.last_activity_at ? t('chambers.workload.lastActivity', { date: formatDateTime(row.last_activity_at, i18n.language) }) : t('chambers.workload.noActivity')}
          </Text>
        </LinkRow>
      ))}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm },
  flex: { flex: 1 },
  gap: { gap: tokens.space.xs },
  offer: { gap: tokens.space.xs + 2 },
  offerCard: { padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm, paddingTop: tokens.space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  stat: {
    minWidth: 104,
    flexGrow: 1,
    flexBasis: '30%',
    gap: tokens.space.xxs,
    padding: tokens.space.sm + 2,
    borderRadius: tokens.radius.control,
    backgroundColor: c.background,
  },
  list: { paddingVertical: tokens.space.xs },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
}));
