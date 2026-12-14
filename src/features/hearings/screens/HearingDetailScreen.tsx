import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { ArrowRight, BellRing, Briefcase, CalendarCheck, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { useCurrentPractice } from '@/features/chambers/queries';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, DateField, Notice, SegmentedControl, TextField, TimeField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { practiceRoutes } from '@/features/practice/routes';
import { addDays, formatDay } from '@/lib/dates';
import { tokens } from '@/theme/tokens';

import { DeliveryStatusBadge, HearingStatusBadge, ReminderStatusBadge, hearingPlace, hearingWhen } from '../components';
import { useHearing, useHearingReminders, useRecordOutcome } from '../queries';
import { hearingRoutes } from '../routes';
import type { Hearing, HearingLink, HearingOutcomeInput, HearingOutcomeStatus } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());

export interface OutcomeDraft {
  status: HearingOutcomeStatus;
  outcome: string;
  reason: string;
  scheduleNext: boolean;
  nextDate: string;
  nextTime: string;
  nextPurpose: string;
  nextCourtroom: string;
}

/**
 * Checks an outcome before it is sent and builds the request body. Rules (same
 * as the API): a cancelled hearing has no next hearing; the next hearing needs
 * a date after this hearing's date.
 */
export function buildOutcome(draft: OutcomeDraft, hearingDate: string, t: TFunction): { input: HearingOutcomeInput | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const withNext = draft.status !== 'cancelled' && draft.scheduleNext;
  if (withNext) {
    if (!draft.nextDate) errors['next_hearing.hearing_date'] = t('hearings.outcome.nextDateRequired');
    else if (draft.nextDate <= hearingDate) errors['next_hearing.hearing_date'] = t('hearings.outcome.nextDateAfter');
  }
  if (Object.keys(errors).length > 0) return { input: null, errors };
  const input: HearingOutcomeInput = {
    status: draft.status,
    outcome: blank(draft.outcome),
    adjournment_reason: draft.status === 'adjourned' ? blank(draft.reason) : null,
  };
  if (withNext) {
    input.next_hearing = {
      hearing_date: draft.nextDate,
      hearing_time: draft.nextTime || null,
      purpose: blank(draft.nextPurpose),
      courtroom: blank(draft.nextCourtroom),
    };
  }
  return { input, errors };
}

/** Advocate: one hearing — details, adjournment chain, outcome and reminders. */
export function HearingDetailScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const query = useHearing(uuid);
  const hearing = query.data?.hearing;

  if (!hearing) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('hearings.detail.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const scheduled = hearing.status === 'scheduled';
  const canManage = can('hearings.manage');
  return (
    <Screen testID="hearing-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('hearings.detail.title') }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {hearingWhen(hearing, i18n.language)}
        </Text>
        <HearingStatusBadge status={hearing.status} />
        {hearing.case ? (
          <Link href={practiceRoutes.case(hearing.case.uuid)} asChild>
            <Text tone="primary" weight="semibold" accessibilityRole="link" testID="hearing-case">
              {[hearing.case.title, hearing.case.case_number].filter(Boolean).join(' · ')}
            </Text>
          </Link>
        ) : null}
      </View>

      <View style={s.wrapRow}>
        {canManage ? (
          <Link href={hearingRoutes.editHearing(hearing.uuid)} asChild>
            <Button title={scheduled ? t('practice.edit') : t('hearings.detail.correct')} size="sm" variant={scheduled ? 'primary' : 'secondary'} icon={Pencil} testID="edit-hearing" />
          </Link>
        ) : null}
        {hearing.case ? (
          <Link href={practiceRoutes.case(hearing.case.uuid)} asChild>
            <Button title={t('hearings.detail.openCase')} size="sm" variant="secondary" icon={Briefcase} />
          </Link>
        ) : null}
      </View>

      <Section title={t('hearings.detail.details')}>
        <DetailRows
          items={[
            { label: t('hearings.fields.court'), value: hearingPlace(hearing) },
            { label: t('hearings.fields.judge'), value: hearing.judge_name },
            { label: t('hearings.fields.purpose'), value: hearing.purpose },
            { label: t('hearings.fields.assignee'), value: hearing.assignee?.name },
            { label: t('hearings.fields.notes'), value: hearing.notes },
          ]}
        />
        {!hearingPlace(hearing) && !hearing.judge_name && !hearing.purpose && !hearing.notes ? <Text variant="small">{t('hearings.detail.noDetails')}</Text> : null}
      </Section>

      {hearing.previous || hearing.next ? (
        <Section title={t('hearings.detail.chain')} description={t('hearings.detail.chainHint')} testID="hearing-chain">
          {hearing.previous ? <ChainLink label={t('hearings.detail.previous')} link={hearing.previous} /> : null}
          {hearing.next ? <ChainLink label={t('hearings.detail.next')} link={hearing.next} /> : null}
        </Section>
      ) : null}

      {scheduled && canManage ? (
        <OutcomeForm key={hearing.uuid} hearing={hearing} />
      ) : scheduled ? null : (
        <Section title={t('hearings.outcome.title')} testID="hearing-outcome">
          <DetailRows
            items={[
              { label: t('hearings.fields.status'), value: t(`hearings.status.${hearing.status}`) },
              { label: t('hearings.fields.outcome'), value: hearing.outcome },
              { label: t('hearings.fields.reason'), value: hearing.adjournment_reason },
              { label: t('hearings.outcome.recordedAt'), value: formatDateTime(hearing.outcome_recorded_at, i18n.language) },
            ]}
          />
        </Section>
      )}

      <Reminders hearingUuid={hearing.uuid} />
    </Screen>
  );
}

function ChainLink({ label, link }: { label: string; link: HearingLink }) {
  const { t, i18n } = useTranslation();
  return (
    <Link href={hearingRoutes.hearing(link.uuid)} asChild>
      <Text tone="primary" weight="semibold" accessibilityRole="link">
        {`${label}: ${formatDay(link.hearing_date, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })} (${t(`hearings.status.${link.status}`)})`}
      </Text>
    </Link>
  );
}

function OutcomeForm({ hearing }: { hearing: Hearing }) {
  const { t } = useTranslation();
  const record = useRecordOutcome(hearing.uuid);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<OutcomeDraft>({
    status: 'held',
    outcome: '',
    reason: '',
    scheduleNext: false,
    nextDate: '',
    nextTime: '',
    nextPurpose: '',
    nextCourtroom: '',
  });
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...fieldErrors(record.error), ...localErrors };
  const message = formError(record.error, t('practice.saveError'), t('auth.networkError'));
  const set = <K extends keyof OutcomeDraft>(key: K) => (value: OutcomeDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  if (!open) {
    return (
      <Card testID="hearing-outcome">
        <Text variant="small">{t('hearings.outcome.prompt')}</Text>
        <Button title={t('hearings.outcome.record')} icon={CalendarCheck} onPress={() => setOpen(true)} testID="record-outcome" />
      </Card>
    );
  }

  const submit = () => {
    const { input, errors: problems } = buildOutcome(draft, hearing.hearing_date, t);
    setLocalErrors(problems);
    if (input) record.mutate(input);
  };

  return (
    <Section title={t('hearings.outcome.record')} description={t('hearings.outcome.description')} testID="hearing-outcome">
      {message ? <Notice tone="danger" message={message} /> : null}
      <SegmentedControl<HearingOutcomeStatus>
        label={t('hearings.fields.status')}
        value={draft.status}
        onChange={(status) => setDraft((current) => ({ ...current, status, scheduleNext: status === 'adjourned' ? true : status === 'cancelled' ? false : current.scheduleNext }))}
        testID="outcome-status"
        options={[
          { value: 'held', label: t('hearings.status.held') },
          { value: 'adjourned', label: t('hearings.status.adjourned') },
          { value: 'cancelled', label: t('hearings.status.cancelled') },
        ]}
      />
      <TextField
        label={t('hearings.fields.outcome')}
        hint={t('hearings.outcome.outcomeHint')}
        value={draft.outcome}
        onChangeText={set('outcome')}
        error={errors.outcome}
        multiline
        style={s.multiline}
      />
      {draft.status === 'adjourned' ? (
        <TextField
          label={t('hearings.fields.reason')}
          placeholder={t('hearings.outcome.reasonPlaceholder')}
          value={draft.reason}
          onChangeText={set('reason')}
          error={errors.adjournment_reason}
        />
      ) : null}
      {draft.status === 'cancelled' ? (
        <Notice message={t('hearings.outcome.cancelledNoNext')} />
      ) : (
        <>
          <View style={s.between}>
            <Text variant="label" style={s.flex}>
              {t('hearings.outcome.scheduleNext')}
            </Text>
            <Switch
              value={draft.scheduleNext}
              onValueChange={set('scheduleNext')}
              accessibilityLabel={t('hearings.outcome.scheduleNext')}
              trackColor={{ true: tokens.color.primary, false: tokens.color.border }}
              testID="schedule-next"
            />
          </View>
          {draft.scheduleNext ? (
            <View style={s.gap}>
              <DateField
                label={t('hearings.outcome.nextDate')}
                value={draft.nextDate}
                onChange={set('nextDate')}
                minimumDate={addDays(hearing.hearing_date, 1)}
                error={errors['next_hearing.hearing_date']}
                hint={t('hearings.outcome.nextDateHint')}
                testID="next-date"
              />
              <TimeField label={t('hearings.fields.time')} value={draft.nextTime} onChange={set('nextTime')} error={errors['next_hearing.hearing_time']} optional testID="next-time" />
              <TextField label={t('hearings.fields.purpose')} value={draft.nextPurpose} onChangeText={set('nextPurpose')} error={errors['next_hearing.purpose']} />
              <TextField label={t('hearings.fields.courtroom')} value={draft.nextCourtroom} onChangeText={set('nextCourtroom')} error={errors['next_hearing.courtroom']} />
            </View>
          ) : null}
        </>
      )}
      <View style={s.wrapRow}>
        <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={() => setOpen(false)} />
        <Button title={t('hearings.outcome.save')} size="sm" loading={record.isPending} onPress={submit} testID="save-outcome" />
      </View>
    </Section>
  );
}

function Reminders({ hearingUuid }: { hearingUuid: string }) {
  const { t, i18n } = useTranslation();
  const query = useHearingReminders(hearingUuid);
  const items = query.data?.items ?? [];
  return (
    <Section title={t('hearings.reminders.title')} description={t('hearings.reminders.description')} testID="hearing-reminders">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? <Text variant="small">{t('hearings.reminders.empty')}</Text> : null}
      {items.map((reminder) => (
        <View key={reminder.uuid} style={styles.reminder} testID={`reminder-${reminder.uuid}`}>
          <View style={s.between}>
            <View style={[s.wrapRow, s.flex]}>
              <BellRing size={16} color={tokens.color.muted} />
              <Text weight="semibold" style={s.flex}>
                {`${t(`hearings.reminders.audience.${reminder.audience}`)}${reminder.recipient ? `: ${reminder.recipient}` : ''}`}
              </Text>
            </View>
            <ReminderStatusBadge status={reminder.status} />
          </View>
          <Text variant="small">
            {[t('hearings.reminders.daysBefore', { count: reminder.days_before }), formatDateTime(reminder.sent_at ?? reminder.remind_at, i18n.language)].join(' · ')}
          </Text>
          {reminder.skip_reason ? (
            <Text variant="small">{t(`hearings.reminders.skip.${reminder.skip_reason}`, { defaultValue: reminder.skip_reason })}</Text>
          ) : null}
          {reminder.deliveries.length > 0 ? (
            <View style={s.wrapRow}>
              {reminder.deliveries.map((delivery) => (
                <View key={delivery.channel} style={styles.delivery}>
                  <Text variant="caption">{t(`notifications.channels.${delivery.channel}`, { defaultValue: delivery.channel })}</Text>
                  <ArrowRight size={12} color={tokens.color.muted} />
                  <DeliveryStatusBadge status={delivery.status} testID={`delivery-${reminder.uuid}-${delivery.channel}`} />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </Section>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  reminder: { gap: tokens.space.xs, paddingTop: tokens.space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
}));
