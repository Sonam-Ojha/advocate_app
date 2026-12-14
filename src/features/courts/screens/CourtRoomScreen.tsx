import { Stack, useLocalSearchParams } from 'expo-router';
import { Megaphone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ChoiceChips, QueryState, Section, practiceStyles } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';

import { MyItems, ReportingNotice, RoomNow, RoomStatusBadge, SourceBadge, SourceLegend, courtStyles as s } from '../components';
import { courtLabel, describeItem, formatAgo, formatClock } from '../format';
import { useCourtStatus, useReportRoom, useRoom } from '../queries';
import { COURTROOM_STATUSES, type CourtroomStatus, type ReportInput } from '../types';

/**
 * Checks a report before it is sent (same rules as the API): a court that is hearing matters needs an
 * item number or a case number, and a case number must contain a digit (never a party's name).
 */
export function buildReport(
  draft: { status: CourtroomStatus; item: string; reference: string; note: string },
  messages: { itemRequired: string; referenceInvalid: string },
): { input: ReportInput | null; errors: Record<string, string> } {
  const hearing = draft.status === 'in_progress';
  const item = draft.item.trim();
  const reference = draft.reference.trim();
  const errors: Record<string, string> = {};
  if (hearing && item === '' && reference === '') errors.item_number = messages.itemRequired;
  if (hearing && item !== '' && (!/^\d+$/.test(item) || Number(item) < 1)) errors.item_number = messages.itemRequired;
  if (hearing && reference !== '' && !/\d/.test(reference)) errors.case_reference = messages.referenceInvalid;
  if (Object.keys(errors).length > 0) return { input: null, errors };
  return {
    input: {
      status: draft.status,
      item_number: hearing && item !== '' ? Number(item) : null,
      case_reference: hearing ? reference || null : null,
      note: draft.note.trim() || null,
    },
    errors,
  };
}

/** Advocate: one court room today — what it is doing now, my matters there, the report form and today's earlier reports. */
export function CourtRoomScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const query = useRoom(uuid);
  const status = useCourtStatus();
  const data = query.data;

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('courts.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const { room, history } = data;
  const lastItem = room.current?.status === 'in_progress' ? room.current.item_number : null;
  const reporting = status.data?.reporting.state;

  return (
    <Screen testID="court-room" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: room.name }} />
      <View style={practiceStyles.hero}>
        <Text variant="title" accessibilityRole="header">
          {room.name}
        </Text>
        <Text variant="small">{[courtLabel(room.court), room.judge_name].filter(Boolean).join(' · ')}</Text>
      </View>

      <Section title={t('courts.room.nowTitle')} description={`${t('courts.board.date', { date: formatDate(data.date, i18n.language) })} · ${t('courts.board.autoRefresh')}`} testID="room-now">
        <RoomNow update={room.current} />
        <MyItems items={room.my_items} />
      </Section>

      {reporting === 'allowed' ? <ReportForm key={room.uuid} roomUuid={room.uuid} lastItem={lastItem} /> : reporting ? <ReportingNotice state={reporting} /> : null}

      <Section title={t('courts.room.historyTitle')} description={t('courts.room.historyDescription')} testID="room-history">
        {history.length === 0 ? <Text variant="small">{t('courts.board.noUpdate')}</Text> : null}
        {history.map((update, index) => {
          const item = describeItem(update, t);
          return (
            <View key={update.uuid} style={[s.row, index > 0 && s.divider]} testID="room-update">
              <View style={s.wrap}>
                <Text weight="medium">
                  {formatClock(update.reported_at, i18n.language)} · {item || t(`courts.roomStatus.${update.status}`)}
                </Text>
                {item ? null : <RoomStatusBadge status={update.status} />}
              </View>
              <Text variant="small">
                {[update.note, update.reported_by ? t('courts.board.reportedBy', { name: update.reported_by.name }) : null, formatAgo(update.reported_at, t)]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <SourceBadge source={update.source} providerLabel={update.provider_label} />
            </View>
          );
        })}
      </Section>

      <SourceLegend />
    </Screen>
  );
}

/**
 * Tell other advocates what the court room is doing now. Only what is on the public cause list:
 * an item number and / or a case number, never a party's name. The report is shown as reported by advocates.
 */
function ReportForm({ roomUuid, lastItem }: { roomUuid: string; lastItem: number | null }) {
  const { t } = useTranslation();
  const report = useReportRoom(roomUuid);
  const [status, setStatus] = useState<CourtroomStatus>('in_progress');
  const [item, setItem] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const server = fieldErrors(report.error);
  const errors = { ...server, ...local };
  const message = formError(report.error, t('practice.saveError'), t('auth.networkError'));
  const hearing = status === 'in_progress';

  const send = (draft: { item: string; reference: string }) => {
    const built = buildReport(
      { status, item: draft.item, reference: draft.reference, note },
      { itemRequired: t('courts.report.itemRequired'), referenceInvalid: t('courts.report.referenceInvalid') },
    );
    setLocal(built.errors);
    setSaved(false);
    if (!built.input) return;
    report.mutate(built.input, {
      onSuccess: () => {
        setSaved(true);
        setItem('');
        setReference('');
        setNote('');
      },
    });
  };

  return (
    <Section title={t('courts.report.title')} description={t('courts.report.description')} testID="report-form">
      {message && Object.keys(server).length === 0 ? <Notice tone="danger" message={message} testID="report-error" /> : null}
      {saved ? <Notice tone="success" message={t('courts.report.saved')} testID="report-saved" /> : null}
      <ChoiceChips<CourtroomStatus>
        label={t('courts.report.status')}
        value={status}
        onChange={setStatus}
        testID="report-status"
        options={COURTROOM_STATUSES.map((value) => ({ value, label: t(`courts.roomStatus.${value}`) }))}
      />
      {hearing ? (
        <>
          <TextField label={t('courts.report.item')} keyboardType="number-pad" value={item} maxLength={4} onChangeText={setItem} error={errors.item_number} testID="report-item" />
          <TextField
            label={t('courts.report.reference')}
            hint={t('courts.report.referenceHint')}
            value={reference}
            maxLength={60}
            autoCapitalize="characters"
            onChangeText={setReference}
            error={errors.case_reference}
            testID="report-reference"
          />
        </>
      ) : null}
      <TextField label={t('courts.report.note')} hint={t('courts.report.noteHint')} value={note} maxLength={150} onChangeText={setNote} error={errors.note} testID="report-note" />
      <View style={s.wrap}>
        <Button title={t('courts.report.submit')} icon={Megaphone} loading={report.isPending} testID="report-submit" onPress={() => send({ item, reference })} />
        {hearing && lastItem !== null ? (
          <Button
            title={t('courts.report.next', { number: lastItem + 1 })}
            variant="secondary"
            disabled={report.isPending}
            testID="report-next"
            onPress={() => send({ item: String(lastItem + 1), reference: '' })}
          />
        ) : null}
      </View>
      <Text variant="small">{t('courts.report.privacy')}</Text>
    </Section>
  );
}
