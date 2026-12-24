/**
 * Recording what happened at a hearing in a few taps (2026-12-24): a sheet with the outcome, the next date (one tap
 * for a week, two weeks or a month; the date field for anything else) and an optional note. Time, purpose and
 * courtroom stay one tap away. After saving, the next date can go to the client on WhatsApp too (clients with the app
 * are told by the server already). Used on the hearing screen and from the dashboard's "Next date pending" card.
 */
import { CalendarCheck, CheckCircle2, MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { BottomSheet, Button, DateField, Notice, SegmentedControl, Switch, TextField, TimeField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ChoiceChips, practiceStyles as s } from '@/features/practice/components';
import { todayIso } from '@/features/practice/format';
import { addDays, formatDay } from '@/lib/dates';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useRecordOutcome } from './queries';
import type { Hearing, HearingOutcomeInput, HearingOutcomeStatus } from './types';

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

type Quick = '7' | '14' | '30' | '';

/** One week, two weeks or a month from today (or from the hearing, if it is still ahead). */
export function quickDate(hearingDate: string, days: number, today: string = todayIso()): string {
  return addDays(hearingDate > today ? hearingDate : today, days);
}

const EMPTY: OutcomeDraft = {
  status: 'adjourned',
  outcome: '',
  reason: '',
  scheduleNext: true,
  nextDate: '',
  nextTime: '',
  nextPurpose: '',
  nextCourtroom: '',
};

/** The "Record outcome" button and its sheet. */
export function RecordOutcomeButton({ hearing, title, size, testID = 'record-outcome' }: { hearing: Hearing; title?: string; size?: 'sm'; testID?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button title={title ?? t('hearings.outcome.record')} icon={CalendarCheck} size={size} onPress={() => setOpen(true)} testID={testID} />
      {open ? <QuickOutcomeSheet hearing={hearing} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function QuickOutcomeSheet({ hearing, onClose }: { hearing: Hearing; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const record = useRecordOutcome(hearing.uuid);
  const [draft, setDraft] = useState<OutcomeDraft>(EMPTY);
  const [quick, setQuick] = useState<Quick>('');
  const [more, setMore] = useState(false);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<HearingOutcomeInput | null>(null);
  const errors = { ...fieldErrors(record.error), ...localErrors };
  const message = formError(record.error, t('practice.saveError'), t('auth.networkError'));
  const set = <K extends keyof OutcomeDraft>(key: K) => (value: OutcomeDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const caseTitle = hearing.case?.title ?? '';
  const day = (iso: string) => formatDay(iso, i18n.language, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const withNext = draft.status !== 'cancelled' && draft.scheduleNext;

  const pickQuick = (value: Quick) => {
    setQuick(value);
    if (value) setDraft((current) => ({ ...current, nextDate: quickDate(hearing.hearing_date, Number(value)) }));
  };

  const submit = () => {
    const { input, errors: problems } = buildOutcome(draft, hearing.hearing_date, t);
    setLocalErrors(problems);
    if (input) record.mutate(input, { onSuccess: () => setSaved(input) });
  };

  if (saved) {
    const next = saved.next_hearing?.hearing_date ?? null;
    const whatsapp = () => {
      const text = t('hearings.outcome.whatsappMessage', { case: caseTitle, date: day(next as string) });
      void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => undefined);
    };
    return (
      <BottomSheet visible onClose={onClose} title={t('hearings.outcome.savedTitle')} testID="outcome-saved">
        <View style={styles.saved}>
          <CheckCircle2 size={40} color={tokens.color.success} />
          <Text weight="semibold" style={styles.center}>
            {caseTitle}
          </Text>
          <Text style={styles.center}>{next ? t('hearings.outcome.savedNext', { date: day(next) }) : t(`hearings.status.${saved.status}`)}</Text>
          <Text variant="small" style={styles.center}>
            {t('hearings.outcome.savedClients')}
          </Text>
        </View>
        {next ? <Button title={t('hearings.outcome.whatsapp')} icon={MessageCircle} variant="secondary" block onPress={whatsapp} testID="outcome-whatsapp" /> : null}
        <Button title={t('hearings.outcome.done')} block onPress={onClose} testID="outcome-done" />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={t('hearings.outcome.quickTitle')}
      description={[caseTitle, day(hearing.hearing_date)].filter(Boolean).join(' · ')}
      testID="hearing-outcome"
      footer={<Button title={t('hearings.outcome.save')} block loading={record.isPending} onPress={submit} testID="save-outcome" />}
    >
      <View style={s.gap}>
        {message ? <Notice tone="danger" message={message} /> : null}
        <SegmentedControl<HearingOutcomeStatus>
          label={t('hearings.fields.status')}
          value={draft.status}
          onChange={(status) => setDraft((current) => ({ ...current, status, scheduleNext: status === 'adjourned' ? true : status === 'cancelled' ? false : current.scheduleNext }))}
          testID="outcome-status"
          options={[
            { value: 'adjourned', label: t('hearings.status.adjourned') },
            { value: 'held', label: t('hearings.status.held') },
            { value: 'cancelled', label: t('hearings.status.cancelled') },
          ]}
        />

        {draft.status === 'cancelled' ? <Notice message={t('hearings.outcome.cancelledNoNext')} /> : null}
        {draft.status === 'held' ? (
          <View style={s.between}>
            <Text variant="label" style={s.flex}>
              {t('hearings.outcome.scheduleNext')}
            </Text>
            <Switch value={draft.scheduleNext} onValueChange={set('scheduleNext')} accessibilityLabel={t('hearings.outcome.scheduleNext')} testID="schedule-next" />
          </View>
        ) : null}

        {withNext ? (
          <>
            <ChoiceChips<Quick>
              label={t('hearings.outcome.quickDates')}
              hideLabel
              value={quick}
              onChange={pickQuick}
              options={[
                { value: '7', label: t('hearings.outcome.in1Week') },
                { value: '14', label: t('hearings.outcome.in2Weeks') },
                { value: '30', label: t('hearings.outcome.in1Month') },
              ]}
              testID="next-date-quick"
            />
            <DateField
              label={t('hearings.outcome.nextDate')}
              value={draft.nextDate}
              onChange={(value) => {
                setQuick('');
                set('nextDate')(value);
              }}
              minimumDate={addDays(hearing.hearing_date, 1)}
              error={errors['next_hearing.hearing_date']}
              testID="next-date"
            />
          </>
        ) : null}

        {draft.status === 'adjourned' ? (
          <TextField
            label={t('hearings.fields.reason')}
            placeholder={t('hearings.outcome.reasonPlaceholder')}
            value={draft.reason}
            onChangeText={set('reason')}
            error={errors.adjournment_reason}
          />
        ) : (
          <TextField
            label={t('hearings.fields.outcome')}
            placeholder={t('hearings.outcome.outcomeHint')}
            value={draft.outcome}
            onChangeText={set('outcome')}
            error={errors.outcome}
            multiline
            style={s.multiline}
          />
        )}

        {withNext ? (
          more ? (
            <View style={s.gap}>
              <TimeField label={t('hearings.fields.time')} value={draft.nextTime} onChange={set('nextTime')} error={errors['next_hearing.hearing_time']} optional testID="next-time" />
              <TextField label={t('hearings.fields.purpose')} value={draft.nextPurpose} onChangeText={set('nextPurpose')} error={errors['next_hearing.purpose']} />
              <TextField label={t('hearings.fields.courtroom')} value={draft.nextCourtroom} onChangeText={set('nextCourtroom')} error={errors['next_hearing.courtroom']} />
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setMore(true)} hitSlop={6} testID="outcome-more">
              <Text tone="primary" weight="semibold">
                {t('hearings.outcome.more')}
              </Text>
            </Pressable>
          )
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    saved: { alignItems: 'center', gap: tokens.space.xs, paddingVertical: tokens.space.md },
    center: { textAlign: 'center' },
  }),
);
