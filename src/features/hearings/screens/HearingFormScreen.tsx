import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarClock, Gavel, Landmark, NotebookPen, Save, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, DateField, IconTile, Notice, TextField, TimeField, useToast, type Tone } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { useTeamMembers } from '@/features/chambers/AssignmentSections';
import { ChoiceChips, QueryState, practiceStyles as s } from '@/features/practice/components';
import { useCase } from '@/features/practice/queries';
import { isIsoDate } from '@/lib/dates';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { CasePicker, type PickedCase } from '../components';
import { useHearing, useScheduleHearing, useUpdateHearing } from '../queries';
import { hearingRoutes } from '../routes';
import type { Hearing, HearingInput } from '../types';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/** The body sent to POST /cases/{case}/hearings or PATCH /hearings/{uuid}. */
export function hearingPayload(values: {
  date: string;
  time: string;
  court: string;
  courtroom: string;
  judge: string;
  purpose: string;
  notes: string;
}): HearingInput {
  return {
    hearing_date: values.date,
    hearing_time: values.time || null,
    court_name: blank(values.court),
    courtroom: blank(values.courtroom),
    judge_name: blank(values.judge),
    purpose: blank(values.purpose),
    notes: blank(values.notes),
  };
}

/**
 * Schedule (/advocate/hearings/new[?case=uuid&date=YYYY-MM-DD]) or edit
 * (/advocate/hearings/:uuid/edit) a hearing.
 */
export function HearingFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ uuid?: string; case?: string; date?: string }>();
  const existing = useHearing(mode === 'edit' ? (params.uuid ?? '') : '');
  const preselected = mode === 'create' ? (params.case ?? '') : '';
  const caseQuery = useCase(preselected);
  const title = mode === 'edit' ? t('hearings.form.editTitle') : t('hearings.form.newTitle');

  if ((mode === 'edit' && !existing.data) || (preselected && !caseQuery.data && !caseQuery.isError)) {
    const query = mode === 'edit' ? existing : caseQuery;
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="form" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const record = caseQuery.data?.case;
  const initialCase: PickedCase | null = existing.data?.hearing.case ?? (record && !record.archived ? { uuid: record.uuid, title: record.title, case_number: record.case_number } : null);
  return (
    <HearingForm
      title={title}
      hearing={existing.data?.hearing}
      initialCase={initialCase}
      initialDate={mode === 'create' && params.date && isIsoDate(params.date) ? params.date : ''}
    />
  );
}

function HearingForm({ title, hearing, initialCase, initialDate }: { title: string; hearing?: Hearing; initialCase: PickedCase | null; initialDate: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [picked, setPicked] = useState<PickedCase | null>(initialCase);
  const [values, setValues] = useState({
    date: hearing?.hearing_date ?? initialDate,
    time: hearing?.hearing_time ?? '',
    court: hearing?.court_name ?? '',
    courtroom: hearing?.courtroom ?? '',
    judge: hearing?.judge_name ?? '',
    purpose: hearing?.purpose ?? '',
    notes: hearing?.notes ?? '',
    outcome: hearing?.outcome ?? '',
    reason: hearing?.adjournment_reason ?? '',
  });
  // Phase 08: in a chamber the hearing can be assigned to a member ('' = nobody).
  const team = useTeamMembers();
  const assignable = team.shared && team.items.length > 1;
  const [assignee, setAssignee] = useState(hearing?.assignee?.uuid ?? '');
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const schedule = useScheduleHearing();
  const update = useUpdateHearing(hearing?.uuid ?? '');
  const mutation = hearing ? update : schedule;
  const errors = { ...fieldErrors(mutation.error), ...localErrors };
  const message = formError(mutation.error, t('practice.saveError'), t('auth.networkError'));
  const scheduled = !hearing || hearing.status === 'scheduled';

  const set = (key: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));
  const field = (key: 'court' | 'courtroom' | 'judge' | 'purpose' | 'notes' | 'outcome' | 'reason', apiKey: string) => ({
    value: values[key],
    onChangeText: set(key),
    error: errors[apiKey],
  });

  const submit = () => {
    const problems: Record<string, string> = {};
    if (!hearing && !picked) problems.case = t('hearings.form.caseRequired');
    if (!values.date) problems.hearing_date = t('hearings.form.dateRequired');
    setLocalErrors(problems);
    if (Object.keys(problems).length > 0) return;

    const input: HearingInput = { ...hearingPayload(values), ...(assignable ? { assigned_to: assignee || null } : {}) };
    const done = (data: { hearing: Hearing }) => {
      toast.show({ message: t('ux.toast.saved'), tone: 'success' });
      router.replace(hearingRoutes.hearing(data.hearing.uuid));
    };
    if (hearing) {
      // Date and time can only change while the hearing is still scheduled (409 otherwise).
      // Once an outcome is recorded, its text and the adjournment reason can still be corrected.
      const { hearing_date: _date, hearing_time: _time, ...rest } = input;
      update.mutate(scheduled ? input : { ...rest, outcome: blank(values.outcome), adjournment_reason: blank(values.reason) }, { onSuccess: done });
    } else if (picked) {
      schedule.mutate({ caseUuid: picked.uuid, input }, { onSuccess: done });
    }
  };

  return (
    <Screen testID="hearing-form">
      <Stack.Screen options={{ title }} />
      {message ? <Notice tone="danger" message={message} /> : null}

      <FormCard icon={CalendarClock} title={t('hearings.form.sectionWhen')}>
        <CasePicker
          label={t('hearings.fields.case')}
          value={picked}
          onChange={setPicked}
          locked={Boolean(hearing)}
          error={errors.case}
        />
        {!scheduled ? <Notice message={t('hearings.form.dateLocked')} /> : null}
        <View style={styles.pair}>
          <View style={styles.half}>
            <DateField label={t('hearings.fields.date')} value={values.date} onChange={set('date')} error={errors.hearing_date} disabled={!scheduled} testID="hearing-date" />
          </View>
          <View style={styles.half}>
            <TimeField
              label={t('hearings.fields.time')}
              value={values.time}
              onChange={set('time')}
              error={errors.hearing_time}
              optional
              disabled={!scheduled}
              testID="hearing-time"
            />
          </View>
        </View>
      </FormCard>

      <FormCard icon={Landmark} tone="warning" title={t('hearings.form.sectionCourt')}>
        <TextField label={t('hearings.fields.court')} placeholder={hearing ? undefined : t('hearings.form.courtPlaceholder')} {...field('court', 'court_name')} />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField label={t('hearings.fields.courtroom')} placeholder={t('hearings.form.courtroomPlaceholder')} {...field('courtroom', 'courtroom')} />
          </View>
          <View style={styles.half}>
            <TextField label={t('hearings.fields.judge')} {...field('judge', 'judge_name')} />
          </View>
        </View>
        <TextField label={t('hearings.fields.purpose')} placeholder={t('hearings.form.purposePlaceholder')} {...field('purpose', 'purpose')} />
        {assignable ? (
          <ChoiceChips<string>
            label={t('hearings.fields.assignee')}
            value={assignee}
            onChange={setAssignee}
            error={errors.assigned_to}
            scrollable
            testID="hearing-assignee"
            options={[
              { value: '', label: t('hearings.form.notAssigned') },
              ...team.items.map((member) => ({ value: member.uuid, label: member.me ? t('tasks.form.me', { name: member.name }) : member.name })),
            ]}
          />
        ) : null}
      </FormCard>

      {!scheduled ? (
        <FormCard icon={Gavel} tone="success" title={t('hearings.outcome.title')}>
          <TextField label={t('hearings.fields.outcome')} multiline style={s.multiline} {...field('outcome', 'outcome')} />
          {hearing?.status === 'adjourned' ? <TextField label={t('hearings.fields.reason')} {...field('reason', 'adjournment_reason')} /> : null}
        </FormCard>
      ) : null}

      <FormCard icon={NotebookPen} tone="accent" title={t('hearings.fields.notes')}>
        <TextField label={t('hearings.fields.notes')} hideLabel placeholder={t('hearings.form.notesPlaceholder')} multiline style={s.multiline} {...field('notes', 'notes')} />
      </FormCard>

      <Button
        title={hearing ? t('practice.saveChanges') : t('hearings.schedule')}
        icon={Save}
        block
        loading={mutation.isPending}
        onPress={submit}
        testID="submit-hearing"
      />
    </Screen>
  );
}

/** A form card with an icon and a title (redesign 2026-12-23: no descriptions). */
function FormCard({ icon, tone = 'primary', title, children }: { icon: LucideIcon; tone?: Tone; title: string; children: ReactNode }) {
  return (
    <Card padding="lg">
      <View style={styles.cardHead}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <Text variant="heading" accessibilityRole="header" style={styles.cardTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
  cardTitle: { flex: 1 },
  // Two short fields side by side; they wrap on very narrow screens.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
  half: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
}));
