import { RotateCcw, Save, UserMinus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { formError } from '@/features/auth/formErrors';
import { ChoiceChips, ConfirmAction } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { permissionDescription, permissionLabel, roleLabel } from './format';
import { useRemoveMember, useUpdateMember } from './queries';
import { ASSIGNABLE_ROLES, CHAMBER_PERMISSIONS, type AssignableRole, type Member } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export interface RemovalResult {
  name: string;
  reassigned: { cases: number; clients: number; hearings: number; tasks: number };
}

/**
 * Owner / `members.manage`: change one member's role, give them custom
 * permissions (or go back to the role's), or remove them and move their work
 * to another member (default: the owner). The owner and yourself are never
 * offered here (the API refuses both).
 */
export function MemberManager({
  chamberUuid,
  member,
  members,
  permissions = [...CHAMBER_PERMISSIONS],
  onRemoved,
}: {
  chamberUuid: string;
  member: Member;
  members: Member[];
  permissions?: string[];
  onRemoved: (result: RemovalResult) => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateMember(chamberUuid);
  const remove = useRemoveMember(chamberUuid);
  const [role, setRole] = useState<string>(member.role);
  const [granted, setGranted] = useState<string[]>(member.permissions);
  const owner = members.find((m) => m.is_owner);
  const others = members.filter((m) => m.uuid !== member.uuid);
  const [reassignTo, setReassignTo] = useState<string>(owner?.uuid ?? others[0]?.uuid ?? '');
  const message = formError(update.error ?? remove.error, t('practice.saveError'), t('auth.networkError'));
  const permissionsChanged = granted.length !== member.permissions.length || granted.some((p) => !member.permissions.includes(p));
  const saving = (kind: 'role' | 'permissions' | 'reset') =>
    update.isPending &&
    (kind === 'role' ? update.variables?.role !== undefined : kind === 'reset' ? update.variables?.permissions === null : Array.isArray(update.variables?.permissions));

  const roleOptions = ASSIGNABLE_ROLES.includes(member.role as AssignableRole) ? ASSIGNABLE_ROLES : [member.role, ...ASSIGNABLE_ROLES];

  return (
    <View style={styles.box} testID={`member-manager-${member.uuid}`}>
      {message ? <Notice tone="danger" message={message} /> : null}
      {update.isSuccess ? <Notice tone="success" message={t('chambers.members.saved')} /> : null}

      <ChoiceChips<string>
        label={t('chambers.members.role')}
        value={role}
        onChange={setRole}
        testID="member-role"
        options={roleOptions.map((value) => ({ value, label: roleLabel(value, t) }))}
      />
      <Button
        title={t('chambers.members.saveRole')}
        size="sm"
        icon={Save}
        disabled={role === member.role}
        loading={saving('role')}
        onPress={() => update.mutate({ user: member.uuid, role })}
        testID="save-member-role"
      />

      <View style={styles.divider} />
      <View style={styles.gap}>
        <Text variant="label" weight="semibold">
          {t('chambers.members.permissionsTitle')}
        </Text>
        <Text variant="small">{member.custom_permissions ? t('chambers.members.customHint') : t('chambers.members.roleHint', { role: roleLabel(member.role, t) })}</Text>
      </View>
      {permissions.map((permission) => (
        <PermissionSwitch
          key={permission}
          permission={permission}
          value={granted.includes(permission)}
          onChange={(on) => setGranted((current) => (on ? [...current, permission] : current.filter((p) => p !== permission)))}
          testID={`member-perm-${permission}`}
        />
      ))}
      <View style={styles.actions}>
        <Button
          title={t('chambers.members.savePermissions')}
          size="sm"
          icon={Save}
          disabled={!permissionsChanged}
          loading={saving('permissions')}
          onPress={() => update.mutate({ user: member.uuid, permissions: granted })}
          testID="save-member-permissions"
        />
        {member.custom_permissions ? (
          <Button
            title={t('chambers.members.useRolePermissions')}
            size="sm"
            variant="secondary"
            icon={RotateCcw}
            loading={saving('reset')}
            onPress={() => update.mutate({ user: member.uuid, permissions: null })}
            testID="reset-member-permissions"
          />
        ) : null}
      </View>

      <View style={styles.divider} />
      <Text variant="label" weight="semibold">
        {t('chambers.members.removeTitle')}
      </Text>
      {others.length > 0 ? (
        <ChoiceChips<string>
          label={t('chambers.members.reassignTo')}
          hint={t('chambers.members.reassignHint')}
          value={reassignTo}
          onChange={setReassignTo}
          testID="reassign-to"
          options={others.map((m) => ({ value: m.uuid, label: m.is_owner ? t('chambers.members.ownerOption', { name: m.name }) : m.name }))}
        />
      ) : null}
      <ConfirmAction
        label={t('chambers.members.remove')}
        question={t('chambers.members.removeConfirm', { name: member.name, to: others.find((m) => m.uuid === reassignTo)?.name ?? owner?.name ?? '' })}
        confirmLabel={t('chambers.members.remove')}
        icon={UserMinus}
        variant="danger"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(
            { user: member.uuid, reassignTo: reassignTo || null },
            { onSuccess: (data) => onRemoved({ name: member.name, reassigned: data?.reassigned ?? { cases: 0, clients: 0, hearings: 0, tasks: 0 } }) },
          )
        }
      />
    </View>
  );
}

/** Switch with a permission's label and description. */
export function PermissionSwitch({
  permission,
  value,
  onChange,
  disabled,
  testID,
}: {
  permission: string;
  value: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const label = permissionLabel(permission, t);
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text variant="label" tone={disabled && !value ? 'muted' : 'default'}>
          {label}
        </Text>
        <Text variant="caption">{permissionDescription(permission, t)}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled || !onChange}
        accessibilityLabel={label}
        trackColor={{ true: c.primary, false: c.border }}
        testID={testID}
      />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  box: { gap: tokens.space.sm + 2, paddingTop: tokens.space.sm },
  gap: { gap: tokens.space.xxs },
  flex: { flex: 1, gap: tokens.space.xxs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, marginVertical: tokens.space.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget },
}));
