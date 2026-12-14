import { Link, useRouter } from 'expo-router';
import { LogOut, RotateCcw, Save, Send, Settings2, UserRound, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, ConfirmAction, DetailRows, Pager, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { usePage } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { InvitationStatusBadge, RoleBadge, StatGrid, WorkloadList } from './components';
import { describeChamberActivity, roleLabel } from './format';
import { MemberManager, PermissionSwitch, type RemovalResult } from './MemberManager';
import {
  useCancelInvitation,
  useChamberAudit,
  useChamberDashboard,
  useChamberInvitations,
  useChamberMembers,
  useChamberRoles,
  useInviteMember,
  useLeaveChamber,
  useSaveRole,
} from './queries';
import { chamberRoutes } from './routes';
import { ASSIGNABLE_ROLES, CHAMBER_ACTIVITY_TYPES, type AssignableRole, type Chamber, type RoleSetting } from './types';
import { themedStyles } from '@/theme/themedStyles';

const has = (chamber: Chamber, permission: string) => chamber.permissions.includes(permission);

// ── Overview ──────────────────────────────────────────────────────────────

/** Chamber details for every member; totals and member workload for `chamber.statistics`. */
export function OverviewSection({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const statistics = has(chamber, 'chamber.statistics');
  const dashboard = useChamberDashboard(chamber.uuid, statistics);
  const totals = dashboard.data?.totals;
  const wide = layout.columns > 1;

  const details = (
    <Section title={t('chambers.overview.details')} testID="chamber-overview">
      <DetailRows
        items={[
          { label: t('chambers.fields.description'), value: chamber.description },
          { label: t('chambers.fields.city'), value: chamber.city },
          { label: t('chambers.fields.court'), value: chamber.court },
          { label: t('chambers.fields.email'), value: chamber.email },
          { label: t('chambers.fields.phone'), value: chamber.phone },
          { label: t('chambers.fields.owner'), value: chamber.owner.name },
          { label: t('chambers.fields.created'), value: formatDate(chamber.created_at, i18n.language) },
        ]}
      />
      <StatGrid
        items={[
          { key: 'members', label: t('chambers.totals.members'), value: chamber.counts.members },
          { key: 'pending', label: t('chambers.totals.pending_invitations'), value: chamber.counts.pending_invitations },
        ]}
      />
    </Section>
  );

  if (!statistics) {
    return (
      <>
        {details}
        <Notice message={t('chambers.overview.noStatistics')} testID="no-statistics" />
      </>
    );
  }

  const stats = (
    <Section title={t('chambers.overview.statistics')} description={t('chambers.overview.statisticsHint')} testID="chamber-statistics">
      <QueryState isPending={dashboard.isPending} isError={dashboard.isError} error={dashboard.error} retrying={dashboard.isFetching} onRetry={() => void dashboard.refetch()} />
      {totals ? (
        <StatGrid
          items={[
            { key: 'senior_advocates', label: t('chambers.totals.senior_advocates'), value: totals.senior_advocates },
            { key: 'advocates', label: t('chambers.totals.advocates'), value: totals.advocates },
            { key: 'junior_advocates', label: t('chambers.totals.junior_advocates'), value: totals.junior_advocates },
            { key: 'staff', label: t('chambers.totals.staff'), value: totals.staff },
            { key: 'clients', label: t('chambers.totals.clients'), value: totals.clients },
            { key: 'cases', label: t('chambers.totals.cases'), value: totals.cases },
            { key: 'active_cases', label: t('chambers.totals.active_cases'), value: totals.active_cases },
            { key: 'hearings_this_week', label: t('chambers.totals.hearings_this_week'), value: totals.hearings_this_week },
            { key: 'overdue_hearings', label: t('chambers.totals.overdue_hearings'), value: totals.overdue_hearings, danger: true },
            { key: 'open_tasks', label: t('chambers.totals.open_tasks'), value: totals.open_tasks },
            { key: 'overdue_tasks', label: t('chambers.totals.overdue_tasks'), value: totals.overdue_tasks, danger: true },
            { key: 'documents', label: t('chambers.totals.documents'), value: totals.documents },
          ]}
        />
      ) : null}
      {dashboard.data ? <Text variant="caption">{t('chambers.overview.generated', { date: formatDateTime(dashboard.data.generated_at, i18n.language) })}</Text> : null}
    </Section>
  );

  const workload = (
    <Section title={t('chambers.workload.title')} description={t('chambers.workload.description')}>
      {dashboard.data ? <WorkloadList chamberUuid={chamber.uuid} items={dashboard.data.members} /> : null}
    </Section>
  );

  return wide ? (
    <View style={styles.row}>
      <View style={styles.half}>
        {details}
        {stats}
      </View>
      <View style={styles.half}>{workload}</View>
    </View>
  ) : (
    <>
      {stats}
      {workload}
      {details}
    </>
  );
}

// ── Members ───────────────────────────────────────────────────────────────

export function MembersSection({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const members = useChamberMembers(chamber.uuid);
  const roles = useChamberRoles(chamber.uuid);
  const leave = useLeaveChamber(chamber.uuid);
  const [open, setOpen] = useState<string | null>(null);
  const [removed, setRemoved] = useState<RemovalResult | null>(null);
  const canManage = has(chamber, 'members.manage');
  const canInvite = has(chamber, 'members.invite');
  const items = members.data?.items ?? [];
  const leaveError = formError(leave.error, t('practice.saveError'), t('auth.networkError'));

  return (
    <View style={s.gap} testID="chamber-members">
      {canInvite ? <InviteForm chamber={chamber} /> : null}
      {removed ? (
        <Notice
          tone="success"
          testID="member-removed"
          message={t('chambers.members.removed', { name: removed.name, ...removed.reassigned })}
        />
      ) : null}
      <QueryState isPending={members.isPending} isError={members.isError} error={members.error} retrying={members.isFetching} onRetry={() => void members.refetch()} />
      {items.map((member) => {
        const manageable = canManage && !member.is_owner && !member.me;
        return (
          <Card key={member.uuid} padding="lg" testID={`member-${member.uuid}`}>
            <View style={s.between}>
              <View style={[s.flex, s.gap]}>
                <Text weight="semibold">{member.me ? t('chambers.members.you', { name: member.name }) : member.name}</Text>
                <View style={s.wrapRow}>
                  <RoleBadge role={member.role} />
                  {member.custom_permissions ? <Badge tone="accent" label={t('chambers.members.customBadge')} /> : null}
                </View>
                <Text variant="caption">
                  {[member.email, member.phone, member.joined_at ? t('chambers.members.joined', { date: formatDate(member.joined_at, i18n.language) }) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </View>
            <View style={s.wrapRow}>
              <Link href={chamberRoutes.member(chamber.uuid, member.uuid)} asChild>
                <Button title={t('chambers.members.details')} size="sm" variant="secondary" icon={UserRound} testID={`open-member-${member.uuid}`} />
              </Link>
              {manageable ? (
                <Button
                  title={open === member.uuid ? t('chambers.members.closeManage') : t('chambers.members.manage')}
                  size="sm"
                  variant="ghost"
                  icon={Settings2}
                  onPress={() => setOpen(open === member.uuid ? null : member.uuid)}
                  testID={`manage-${member.uuid}`}
                />
              ) : null}
            </View>
            {manageable && open === member.uuid ? (
              <MemberManager
                key={`${member.role}-${member.permissions.join()}`}
                chamberUuid={chamber.uuid}
                member={member}
                members={items}
                permissions={roles.data?.permissions}
                onRemoved={(result) => {
                  setOpen(null);
                  setRemoved(result);
                }}
              />
            ) : null}
          </Card>
        );
      })}

      {chamber.role !== 'owner' ? (
        <Section title={t('chambers.members.leaveTitle')} description={t('chambers.members.leaveDescription')} testID="leave-chamber">
          {leaveError ? <Notice tone="danger" message={leaveError} /> : null}
          <ConfirmAction
            label={t('chambers.members.leave')}
            question={t('chambers.members.leaveConfirm', { name: chamber.name })}
            confirmLabel={t('chambers.members.leave')}
            icon={LogOut}
            variant="danger"
            pending={leave.isPending}
            onConfirm={() => leave.mutate(undefined, { onSuccess: () => router.replace(chamberRoutes.home) })}
          />
        </Section>
      ) : null}
    </View>
  );
}

/** `members.invite`: invite an advocate by mobile number (E.164) or email with a role. */
function InviteForm({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation();
  const invite = useInviteMember(chamber.uuid);
  const [contact, setContact] = useState('');
  const [role, setRole] = useState<AssignableRole>('junior_advocate');
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState<string | undefined>();
  const errors = fieldErrors(invite.error);
  const message = formError(invite.error, t('practice.saveError'), t('auth.networkError'));
  // Only owners / members.manage may invite a senior advocate.
  const roles = ASSIGNABLE_ROLES.filter((r) => r !== 'senior_advocate' || has(chamber, 'members.manage'));

  const submit = () => {
    const value = contact.trim();
    if (!/^\+[1-9]\d{7,14}$/.test(value) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setLocalError(t('chambers.invite.contactInvalid'));
      return;
    }
    setLocalError(undefined);
    invite.mutate(
      { contact: value, role, message: note.trim() || null },
      {
        onSuccess: () => {
          setContact('');
          setNote('');
        },
      },
    );
  };

  return (
    <Section title={t('chambers.invite.title')} description={t('chambers.invite.description')} testID="chamber-invite-form">
      {message ? <Notice tone="danger" message={message} /> : null}
      {invite.isSuccess ? (
        <Notice
          tone="success"
          message={t('chambers.invite.sent', { date: formatDateTime(invite.data.invitation.expires_at, i18n.resolvedLanguage) })}
          testID="invite-sent"
        />
      ) : null}
      <TextField
        label={t('chambers.invite.contact')}
        hint={t('chambers.invite.contactHint')}
        value={contact}
        onChangeText={setContact}
        error={localError ?? errors.contact}
        autoCapitalize="none"
        keyboardType="email-address"
        testID="invite-contact"
      />
      <ChoiceChips<AssignableRole>
        label={t('chambers.invite.role')}
        value={role}
        onChange={setRole}
        error={errors.role}
        testID="invite-role"
        options={roles.map((value) => ({ value, label: roleLabel(value, t) }))}
      />
      <TextField label={t('chambers.invite.message')} value={note} onChangeText={setNote} error={errors.message} maxLength={500} multiline style={s.multiline} />
      <Button title={t('chambers.invite.send')} icon={Send} loading={invite.isPending} disabled={contact.trim() === ''} onPress={submit} testID="send-invitation" />
    </Section>
  );
}

// ── Invitations ───────────────────────────────────────────────────────────

export function InvitationsSection({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<'pending' | 'all'>('pending');
  const query = useChamberInvitations(chamber.uuid, status);
  const cancel = useCancelInvitation(chamber.uuid);
  const message = formError(cancel.error, t('practice.saveError'), t('auth.networkError'));
  const items = query.data?.items ?? [];

  return (
    <View style={s.gap} testID="chamber-invitations">
      <ChoiceChips<'pending' | 'all'>
        label={t('chambers.invitations.filter')}
        value={status}
        onChange={setStatus}
        testID="invitation-status-filter"
        options={[
          { value: 'pending', label: t('chambers.invitations.pending') },
          { value: 'all', label: t('chambers.invitations.all') },
        ]}
      />
      {message ? <Notice tone="danger" message={message} /> : null}
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? (
        <Card>
          <Text variant="small">{status === 'pending' ? t('chambers.invitations.emptyPending') : t('chambers.invitations.empty')}</Text>
        </Card>
      ) : null}
      {items.map((invitation) => (
        <Card key={invitation.uuid} testID={`invitation-${invitation.uuid}`}>
          <View style={s.between}>
            <Text weight="semibold" style={s.flex}>
              {invitation.contact}
            </Text>
            <InvitationStatusBadge status={invitation.status} />
          </View>
          <View style={s.wrapRow}>
            <RoleBadge role={invitation.role} />
            <Text variant="caption">
              {[
                invitation.invited_by ? t('chambers.invitations.invitedBy', { name: invitation.invited_by.name }) : null,
                invitation.created_at ? formatDateTime(invitation.created_at, i18n.language) : null,
                invitation.status === 'pending' && invitation.expires_at ? t('chambers.invitations.expires', { date: formatDate(invitation.expires_at, i18n.language) }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          {invitation.message ? <Text variant="small">{invitation.message}</Text> : null}
          {invitation.status === 'pending' ? (
            <ConfirmAction
              label={t('chambers.invitations.cancel')}
              question={t('chambers.invitations.cancelConfirm', { contact: invitation.contact })}
              confirmLabel={t('chambers.invitations.cancel')}
              icon={XCircle}
              variant="danger"
              pending={cancel.isPending && cancel.variables === invitation.uuid}
              onConfirm={() => cancel.mutate(invitation.uuid)}
            />
          ) : null}
        </Card>
      ))}
    </View>
  );
}

// ── Roles ─────────────────────────────────────────────────────────────────

/** Permissions per role, one role at a time; the owner (and `members.manage`) can change or reset them. */
export function RolesSection({ chamber }: { chamber: Chamber }) {
  const { t } = useTranslation();
  const query = useChamberRoles(chamber.uuid);
  const [selected, setSelected] = useState<string>('senior_advocate');
  const roles = query.data?.roles ?? [];
  const current = roles.find((r) => r.role === selected) ?? roles[0];

  return (
    <View style={s.gap} testID="chamber-roles">
      <Text variant="small">{t('chambers.roles.description')}</Text>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {query.data && current ? (
        <>
          <ChoiceChips<string>
            label={t('chambers.roles.pick')}
            value={current.role}
            onChange={setSelected}
            testID="role-picker"
            options={roles.map((r) => ({ value: r.role, label: roleLabel(r.role, t) }))}
          />
          <RoleEditor
            key={`${current.role}-${current.permissions.join()}`}
            chamber={chamber}
            setting={current}
            permissions={query.data.permissions}
            editable={has(chamber, 'members.manage') && query.data.assignable_roles.includes(current.role)}
          />
        </>
      ) : null}
    </View>
  );
}

function RoleEditor({ chamber, setting, permissions, editable }: { chamber: Chamber; setting: RoleSetting; permissions: string[]; editable: boolean }) {
  const { t } = useTranslation();
  const save = useSaveRole(chamber.uuid);
  const [granted, setGranted] = useState<string[]>(setting.permissions);
  const changed = granted.length !== setting.permissions.length || granted.some((p) => !setting.permissions.includes(p));
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const allLocked = setting.role === 'owner' || setting.role === 'admin';

  return (
    <Section
      title={roleLabel(setting.role, t)}
      description={allLocked ? t('chambers.roles.ownerAll') : editable ? t('chambers.roles.editHint') : t('chambers.roles.readOnly')}
      testID={`role-${setting.role}`}
    >
      <View style={s.wrapRow}>
        {setting.customized ? <Badge tone="accent" label={t('chambers.roles.customized')} /> : <Badge label={t('chambers.roles.defaults')} />}
      </View>
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess ? <Notice tone="success" message={t('chambers.roles.saved')} /> : null}
      {permissions.map((permission) => (
        <PermissionSwitch
          key={permission}
          permission={permission}
          value={allLocked || granted.includes(permission)}
          disabled={!editable || allLocked}
          onChange={editable && !allLocked ? (on) => setGranted((current) => (on ? [...current, permission] : current.filter((p) => p !== permission))) : undefined}
          testID={`role-${setting.role}-${permission}`}
        />
      ))}
      {editable && !allLocked ? (
        <View style={s.wrapRow}>
          <Button
            title={t('chambers.roles.save')}
            size="sm"
            icon={Save}
            disabled={!changed}
            loading={save.isPending && save.variables?.permissions !== null}
            onPress={() => save.mutate({ role: setting.role, permissions: granted })}
            testID={`save-role-${setting.role}`}
          />
          {setting.customized ? (
            <ConfirmAction
              label={t('chambers.roles.reset')}
              question={t('chambers.roles.resetConfirm', { role: roleLabel(setting.role, t) })}
              confirmLabel={t('chambers.roles.reset')}
              icon={RotateCcw}
              pending={save.isPending && save.variables?.permissions === null}
              onConfirm={() => save.mutate({ role: setting.role, permissions: null })}
            />
          ) : null}
        </View>
      ) : null}
    </Section>
  );
}

// ── Audit ─────────────────────────────────────────────────────────────────

export function AuditSection({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation();
  const [type, setType] = useState('');
  const [member, setMember] = useState('');
  const [page, setPage] = usePage(`${type}|${member}`);
  const members = useChamberMembers(chamber.uuid);
  const query = useChamberAudit(chamber.uuid, { type, member, page });
  const items = query.data?.items ?? [];

  return (
    <View style={s.gap} testID="chamber-audit">
      <Card padding="lg">
        <ChoiceChips<string>
          label={t('chambers.audit.type')}
          value={type}
          onChange={setType}
          testID="audit-type-filter"
          options={[{ value: '', label: t('chambers.audit.allTypes') }, ...CHAMBER_ACTIVITY_TYPES.map((value) => ({ value, label: t(`chambers.activityType.${value}`) }))]}
        />
        <ChoiceChips<string>
          label={t('chambers.audit.member')}
          value={member}
          onChange={setMember}
          testID="audit-member-filter"
          options={[{ value: '', label: t('chambers.audit.allMembers') }, ...(members.data?.items ?? []).map((m) => ({ value: m.uuid, label: m.name }))]}
        />
      </Card>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? (
        <Card>
          <Text variant="small">{t('chambers.audit.empty')}</Text>
        </Card>
      ) : null}
      {items.length > 0 ? (
        <Card padding="lg">
          {items.map((entry, index) => (
            <View key={entry.uuid} style={[styles.entry, index > 0 && styles.divider]} testID={`audit-${entry.uuid}`}>
              <Text weight="medium">{describeChamberActivity(entry, t)}</Text>
              <Text variant="caption">
                {[entry.actor ? t('chambers.audit.by', { name: entry.actor.name }) : t('chambers.audit.system'), formatDateTime(entry.created_at, i18n.language)]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
      {query.data ? <Pager pagination={query.data.pagination} onChange={setPage} /> : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
  half: { flex: 1, gap: tokens.space.md },
  entry: { gap: tokens.space.xxs, paddingVertical: tokens.space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
}));
