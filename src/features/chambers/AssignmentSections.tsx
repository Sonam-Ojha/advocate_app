import { Pencil, Save } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { formError } from '@/features/auth/formErrors';
import { usePracticeMembers } from '@/features/hearings/queries';
import type { PracticeMember } from '@/features/hearings/types';
import { ChoiceChips, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import type { Client, LegalCase } from '@/features/practice/types';
import { tokens } from '@/theme/tokens';

import { RoleBadge } from './components';
import { useAssignCase, useAssignClient, useCurrentPractice } from './queries';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/**
 * Members of the selected practice when it has more than one (chambers);
 * `[]` in an independent practice, where assignment does not apply.
 * GET /practice/members lists everyone only for callers with `work.assign`.
 */
export function useTeamMembers() {
  const { practice, can } = useCurrentPractice();
  const shared = !practice || practice.members > 1;
  const query = usePracticeMembers(shared);
  const items = shared ? (query.data?.items ?? []) : [];
  return { query, items, shared: shared && (items.length > 1 || (practice?.members ?? 0) > 1), canAssign: can('work.assign') };
}

const memberLabel = (member: PracticeMember, t: TFunction) =>
  member.me ? t('tasks.form.me', { name: member.name }) : member.name;

/** Case detail: responsible advocate and the case team; `work.assign` can change both. */
export function CaseTeamSection({ record }: { record: LegalCase }) {
  const { t } = useTranslation();
  const team = useTeamMembers();
  const [editing, setEditing] = useState(false);
  if (!team.shared) return null;
  const editable = team.canAssign && !record.archived && team.items.length > 1;

  return (
    <Section title={t('chambers.assignment.caseTitle')} description={t('chambers.assignment.caseDescription')} testID="case-team">
      <View style={s.gap}>
        <Text variant="caption">{t('chambers.assignment.responsible')}</Text>
        <Text weight="semibold" testID="case-responsible-name">
          {record.advocate?.name ?? t('chambers.assignment.nobody')}
        </Text>
      </View>
      <View style={s.gap}>
        <Text variant="caption">{t('chambers.assignment.team')}</Text>
        {(record.team ?? []).length === 0 ? <Text variant="small">{t('chambers.assignment.noTeam')}</Text> : null}
        {(record.team ?? []).map((member) => (
          <View key={member.uuid} style={s.wrapRow}>
            <Text>{member.name}</Text>
            <RoleBadge role={member.role} />
          </View>
        ))}
      </View>
      {editable && !editing ? (
        <Button title={t('chambers.assignment.change')} size="sm" variant="secondary" icon={Pencil} onPress={() => setEditing(true)} testID="change-team" />
      ) : null}
      {editable && editing ? <CaseTeamForm record={record} members={team.items} onDone={() => setEditing(false)} /> : null}
    </Section>
  );
}

function CaseTeamForm({ record, members, onDone }: { record: LegalCase; members: PracticeMember[]; onDone: () => void }) {
  const { t } = useTranslation();
  const assign = useAssignCase(record.uuid);
  const [responsible, setResponsible] = useState(record.advocate?.uuid ?? members.find((m) => m.me)?.uuid ?? members[0]?.uuid ?? '');
  const [selected, setSelected] = useState<string[]>((record.team ?? []).map((m) => m.uuid));
  const message = formError(assign.error, t('practice.saveError'), t('auth.networkError'));
  // The responsible advocate is on the case anyway; the team lists the others (at most 20).
  const team = selected.filter((uuid) => uuid !== responsible);

  return (
    <View style={styles.form} testID="case-team-form">
      {message ? <Notice tone="danger" message={message} /> : null}
      <ChoiceChips<string>
        label={t('chambers.assignment.responsible')}
        value={responsible}
        onChange={setResponsible}
        testID="case-responsible"
        options={members.map((m) => ({ value: m.uuid, label: memberLabel(m, t) }))}
      />
      <Text variant="label">{t('chambers.assignment.team')}</Text>
      {members
        .filter((m) => m.uuid !== responsible)
        .map((member) => (
          <View key={member.uuid} style={styles.switchRow}>
            <Text style={s.flex}>{memberLabel(member, t)}</Text>
            <Switch
              value={selected.includes(member.uuid)}
              onValueChange={(on) => setSelected((current) => (on ? [...current, member.uuid] : current.filter((u) => u !== member.uuid)))}
              disabled={!selected.includes(member.uuid) && team.length >= 20}
              accessibilityLabel={t('chambers.assignment.onTeam', { name: member.name })}
              trackColor={{ true: c.primary, false: c.border }}
              testID={`team-${member.uuid}`}
            />
          </View>
        ))}
      <View style={s.wrapRow}>
        <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={onDone} />
        <Button
          title={t('chambers.assignment.save')}
          size="sm"
          icon={Save}
          loading={assign.isPending}
          disabled={!responsible}
          onPress={() => assign.mutate({ advocate_id: responsible, team }, { onSuccess: onDone })}
          testID="save-team"
        />
      </View>
    </View>
  );
}

/** Client detail: change the responsible advocate (`work.assign`, chambers only). */
export function ClientAdvocateSection({ client }: { client: Client }) {
  const { t } = useTranslation();
  const team = useTeamMembers();
  const assign = useAssignClient(client.uuid);
  const [responsible, setResponsible] = useState(client.advocate?.uuid ?? '');
  const message = formError(assign.error, t('practice.saveError'), t('auth.networkError'));
  if (!team.shared || !team.canAssign || client.archived) return null;

  return (
    <Section title={t('chambers.assignment.clientTitle')} description={t('chambers.assignment.clientDescription')} testID="client-advocate">
      <QueryState isPending={team.query.isPending} isError={team.query.isError} error={team.query.error} retrying={team.query.isFetching} onRetry={() => void team.query.refetch()} />
      {message ? <Notice tone="danger" message={message} /> : null}
      {assign.isSuccess ? <Notice tone="success" message={t('chambers.assignment.saved')} /> : null}
      {team.items.length > 1 ? (
        <>
          <ChoiceChips<string>
            label={t('chambers.assignment.responsible')}
            value={responsible}
            onChange={setResponsible}
            testID="client-responsible"
            options={team.items.map((m) => ({ value: m.uuid, label: memberLabel(m, t) }))}
          />
          <Button
            title={t('chambers.assignment.save')}
            size="sm"
            icon={Save}
            loading={assign.isPending}
            disabled={!responsible || responsible === client.advocate?.uuid}
            onPress={() => assign.mutate({ advocate_id: responsible })}
            testID="save-client-advocate"
          />
        </>
      ) : null}
    </Section>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.sm + 2, paddingTop: tokens.space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget },
}));
