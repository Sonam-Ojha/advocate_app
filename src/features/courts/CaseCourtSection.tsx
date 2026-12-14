import { Link } from 'expo-router';
import { CalendarPlus, ExternalLink, FileText, ListOrdered, Pencil, Plus, RefreshCw, Scale, ScrollText, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, DateField, EmptyState, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { ConfirmAction, DetailRows, QueryState, Section, practiceStyles } from '@/features/practice/components';
import { formatDate, relativeDay, todayIso } from '@/features/practice/format';
import { practiceRoutes } from '@/features/practice/routes';
import { ApiError } from '@/lib/api/client';

import { SourceBadge, SourceLegend, courtStyles as s } from './components';
import { CourtroomPicker, type PickedRoom } from './CourtroomPicker';
import { describeProviderError, roomLabel } from './format';
import { useCaseCourtRecord, useCourtRecordMutations, useCourtStatus, useRemoveCauseListItem, useSaveCauseListItem } from './queries';
import { courtRoutes } from './routes';
import {
  TRACKING_DATE_FIELDS,
  TRACKING_TEXT_FIELDS,
  type CaseCourtRecord,
  type CourtEntry,
  type CourtEntryKind,
  type TrackingField,
  type TrackingInput,
} from './types';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/**
 * Case screen "Court" section: what the court says about the case (status, hearing history, orders) and where
 * it is listed. Entered by hand, or brought from a court data provider by CNR number when one is connected.
 */
export function CaseCourtSection({ caseUuid }: { caseUuid: string }) {
  const { t } = useTranslation();
  const query = useCaseCourtRecord(caseUuid);
  const record = query.data;

  if (!record) return <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />;

  return (
    <View style={s.gap} testID="case-court">
      <DataSourceNotice record={record} />
      <StatusSection record={record} />
      <CauseListSection record={record} />
      <EntriesSection record={record} kind="hearing" />
      <EntriesSection record={record} kind="order" />
      <SourceLegend />
      <Text variant="small">{t('courts.record.diaryNote')}</Text>
    </View>
  );
}

/** No provider: how to check the court's own services by hand. With a provider: the fetch button. */
function DataSourceNotice({ record }: { record: CaseCourtRecord }) {
  const { t } = useTranslation();
  const status = useCourtStatus();
  const { refresh } = useCourtRecordMutations(record.case.uuid);
  const official = status.data?.official;
  const cnr = record.case.cnr_number;
  const providerError = refresh.error instanceof ApiError && typeof refresh.error.meta?.provider_error === 'string' ? refresh.error.meta.provider_error : null;
  const refreshError = formError(refresh.error, t('practice.saveError'), t('auth.networkError'));

  if (record.provider) {
    return (
      <Section
        title={t('courts.record.providerTitle', { provider: record.provider.label })}
        description={(cnr ? t('courts.record.providerHint', { cnr }) : t('courts.record.cnrMissing')) + (record.provider.source === 'sandbox' ? ` ${t('courts.record.sandboxHint')}` : '')}
        testID="court-provider"
      >
        {record.can_manage ? (
          record.can_refresh ? (
            <Button title={t('courts.record.refresh')} icon={RefreshCw} loading={refresh.isPending} testID="court-refresh" onPress={() => refresh.mutate()} />
          ) : (
            <Link href={practiceRoutes.editCase(record.case.uuid)} asChild>
              <Button title={t('courts.record.addCnr')} variant="secondary" testID="court-add-cnr" />
            </Link>
          )
        ) : null}
        {refresh.isError && refreshError ? (
          <Notice tone="danger" message={[refreshError, describeProviderError(providerError, t)].filter(Boolean).join(' ')} testID="court-refresh-error" />
        ) : null}
        {refresh.isSuccess ? <Notice tone="success" message={t('courts.record.refreshed')} testID="court-refreshed" /> : null}
      </Section>
    );
  }

  const searchUrl = official?.cnr_search_url;
  return (
    <Section title={t('courts.record.manualTitle')} description={t('courts.record.manualBody')} testID="court-manual">
      <Text variant="small">{cnr ? t('courts.record.cnr', { cnr }) : t('courts.record.cnrMissing')}</Text>
      {searchUrl ? (
        <Button title={t('courts.record.openEcourts')} variant="secondary" size="sm" iconRight={ExternalLink} testID="open-ecourts" onPress={() => void Linking.openURL(searchUrl)} />
      ) : null}
      {official?.sms_number && official.sms_prefix && cnr ? (
        <Text variant="small" testID="court-sms">
          {t('courts.record.sms', { text: `${official.sms_prefix} ${cnr}`, number: official.sms_number })}
        </Text>
      ) : null}
    </Section>
  );
}

function StatusSection({ record }: { record: CaseCourtRecord }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [editing, setEditing] = useState(false);
  const tracking = record.tracking;

  return (
    <Section title={t('courts.record.statusTitle')} description={t('courts.record.statusDescription')} testID="court-status">
      {editing ? (
        <StatusForm record={record} onDone={() => setEditing(false)} />
      ) : (
        <>
          {tracking ? (
            <>
              <View style={s.wrap}>
                <SourceBadge source={tracking.source} providerLabel={tracking.provider_label} />
                <Text variant="small">
                  {tracking.source === 'manual'
                    ? t('courts.record.enteredBy', { name: tracking.updated_by?.name ?? '—', when: formatDateTime(tracking.updated_at, lang) })
                    : t('courts.record.fetchedAt', { when: formatDateTime(tracking.synced_at, lang) })}
                </Text>
              </View>
              {tracking.last_sync_error ? (
                <Notice tone="warning" message={t('courts.record.lastSyncFailed', { reason: describeProviderError(tracking.last_sync_error, t) })} />
              ) : null}
              <DetailRows
                items={[
                  ...TRACKING_TEXT_FIELDS.map((field) => ({ label: t(`courts.fields.${field}`), value: tracking[field] })),
                  ...TRACKING_DATE_FIELDS.map((field) => ({ label: t(`courts.fields.${field}`), value: formatDate(tracking[field], lang) })),
                ]}
              />
              {record.next_date_in_diary === false && tracking.next_hearing_date ? (
                <>
                  <Notice
                    tone="warning"
                    title={t('courts.record.notInDiaryTitle')}
                    message={t('courts.record.notInDiary', { date: formatDate(tracking.next_hearing_date, lang) })}
                    testID="court-not-in-diary"
                  />
                  {record.can_manage ? (
                    <Link href={hearingRoutes.newHearing({ case: record.case.uuid, date: tracking.next_hearing_date })} asChild>
                      <Button title={t('hearings.schedule')} variant="secondary" size="sm" icon={CalendarPlus} testID="court-schedule-hearing" />
                    </Link>
                  ) : null}
                </>
              ) : null}
            </>
          ) : (
            <EmptyState icon={Scale} title={t('courts.record.emptyTitle')} description={t('courts.record.emptyDescription')} />
          )}
          {record.can_manage ? (
            <Button
              title={tracking ? t('courts.record.edit') : t('courts.record.enter')}
              variant="secondary"
              size="sm"
              icon={Pencil}
              testID="court-edit-status"
              onPress={() => setEditing(true)}
            />
          ) : null}
        </>
      )}
    </Section>
  );
}

function StatusForm({ record, onDone }: { record: CaseCourtRecord; onDone: () => void }) {
  const { t } = useTranslation();
  const { save } = useCourtRecordMutations(record.case.uuid);
  const [values, setValues] = useState<Record<TrackingField, string>>(() => {
    const initial = {} as Record<TrackingField, string>;
    for (const field of [...TRACKING_TEXT_FIELDS, ...TRACKING_DATE_FIELDS]) initial[field] = record.tracking?.[field] ?? '';
    return initial;
  });
  const errors = fieldErrors(save.error);
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const set = (field: TrackingField, value: string) => setValues((current) => ({ ...current, [field]: value }));

  const submit = () => {
    const input: TrackingInput = {};
    for (const field of [...TRACKING_TEXT_FIELDS, ...TRACKING_DATE_FIELDS]) input[field] = blank(values[field]);
    save.mutate(input, { onSuccess: onDone });
  };

  return (
    <View style={s.gap} testID="court-status-form">
      <Text variant="small">{t('courts.record.formHint')}</Text>
      {record.tracking && record.tracking.source !== 'manual' ? <Notice tone="warning" message={t('courts.record.overwriteHint')} /> : null}
      {message && Object.keys(errors).length === 0 ? <Notice tone="danger" message={message} /> : null}
      {TRACKING_TEXT_FIELDS.map((field) => (
        <TextField key={field} label={t(`courts.fields.${field}`)} value={values[field]} maxLength={150} onChangeText={(value) => set(field, value)} error={errors[field]} testID={`court-${field}`} />
      ))}
      {TRACKING_DATE_FIELDS.map((field) => (
        <DateField key={field} label={t(`courts.fields.${field}`)} value={values[field]} onChange={(value) => set(field, value)} error={errors[field]} optional testID={`court-${field}`} />
      ))}
      <View style={s.wrap}>
        <Button title={t('courts.record.save')} loading={save.isPending} testID="court-save-status" onPress={submit} />
        <Button title={t('practice.cancel')} variant="ghost" onPress={onDone} />
      </View>
    </View>
  );
}

/** Where the case is listed (court room, day, item number): the live board uses it to tell the advocate when the matter is coming up. */
function CauseListSection({ record }: { record: CaseCourtRecord }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [adding, setAdding] = useState(false);
  const remove = useRemoveCauseListItem();

  return (
    <Section title={t('courts.causeList.caseTitle')} description={t('courts.causeList.caseDescription')} testID="court-cause-list">
      {record.cause_list.length === 0 && !adding ? <EmptyState icon={ListOrdered} title={t('courts.causeList.emptyTitle')} description={t('courts.causeList.caseEmpty')} /> : null}
      {record.cause_list.map((item, index) => (
        <View key={item.uuid} style={[s.row, index > 0 && s.divider]} testID="case-cause-item">
          <Text weight="medium">
            {formatDate(item.list_date, lang)} · {relativeDay(item.list_date, t)} · {t('courts.board.item', { number: item.item_number })}
          </Text>
          <Link href={courtRoutes.room(item.courtroom.uuid)} asChild>
            <Text variant="small" tone="primary" accessibilityRole="link">
              {roomLabel(item.courtroom)}
            </Text>
          </Link>
          {item.notes ? <Text variant="small">{item.notes}</Text> : null}
          <View style={s.wrap}>
            <SourceBadge source={item.source} providerLabel={item.provider_label} />
            {record.can_manage ? (
              <ConfirmAction
                label={t('courts.causeList.remove')}
                question={t('courts.causeList.removeQuestion')}
                confirmLabel={t('courts.causeList.remove')}
                icon={Trash2}
                variant="danger"
                pending={remove.isPending}
                onConfirm={() => remove.mutate(item.uuid)}
              />
            ) : null}
          </View>
        </View>
      ))}
      {adding ? (
        <CauseListForm caseUuid={record.case.uuid} defaultDate={record.case.next_hearing_date} onDone={() => setAdding(false)} />
      ) : record.can_manage ? (
        <Button title={t('courts.causeList.add')} variant="secondary" size="sm" icon={Plus} testID="add-cause-item" onPress={() => setAdding(true)} />
      ) : null}
    </Section>
  );
}

function CauseListForm({ caseUuid, defaultDate, onDone }: { caseUuid: string; defaultDate: string | null; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveCauseListItem(caseUuid);
  const today = todayIso();
  const [room, setRoom] = useState<PickedRoom | null>(null);
  const [date, setDate] = useState(defaultDate && defaultDate >= today ? defaultDate : today);
  const [item, setItem] = useState('');
  const [notes, setNotes] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const server = fieldErrors(save.error);
  const errors = { ...server, ...local };
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));

  const submit = () => {
    const problems: Record<string, string> = {};
    if (!room) problems.courtroom = t('courts.causeList.roomRequired');
    if (!date) problems.list_date = t('courts.causeList.dateRequired');
    if (!/^\d+$/.test(item.trim()) || Number(item) < 1) problems.item_number = t('courts.causeList.itemRequired');
    setLocal(problems);
    if (Object.keys(problems).length > 0 || !room) return;
    save.mutate({ courtroom: room.uuid, list_date: date, item_number: Number(item), notes: blank(notes) }, { onSuccess: onDone });
  };

  return (
    <View style={s.form} testID="cause-item-form">
      <Text variant="small">{t('courts.causeList.formHint')}</Text>
      {message && Object.keys(server).length === 0 ? <Notice tone="danger" message={message} /> : null}
      <CourtroomPicker onChange={setRoom} error={errors.courtroom} />
      <DateField label={t('courts.causeList.date')} value={date} onChange={setDate} error={errors.list_date} testID="cause-date" />
      <TextField label={t('courts.causeList.item')} keyboardType="number-pad" value={item} maxLength={4} onChangeText={setItem} error={errors.item_number} testID="cause-item-number" />
      <TextField label={t('courts.causeList.notes')} value={notes} maxLength={200} onChangeText={setNotes} error={errors.notes} />
      <View style={s.wrap}>
        <Button title={t('courts.causeList.save')} loading={save.isPending} testID="save-cause-item" onPress={submit} />
        <Button title={t('practice.cancel')} variant="ghost" onPress={onDone} />
      </View>
    </View>
  );
}

/** Hearing history or orders of the court record. Entries from a provider are read-only; typed entries can be changed. */
function EntriesSection({ record, kind }: { record: CaseCourtRecord; kind: CourtEntryKind }) {
  const { t } = useTranslation();
  const entries = kind === 'hearing' ? record.hearings : record.orders;
  const [open, setOpen] = useState<string | null>(null);
  const { removeEntry } = useCourtRecordMutations(record.case.uuid);
  const copy = kind === 'hearing' ? 'history' : 'orders';

  return (
    <Section title={t(`courts.${copy}.title`)} description={t(`courts.${copy}.description`)} testID={`court-${copy}`}>
      {entries.length === 0 && open !== 'new' ? (
        <EmptyState icon={kind === 'hearing' ? ScrollText : FileText} title={t(`courts.${copy}.emptyTitle`)} description={t(`courts.${copy}.empty`)} />
      ) : null}
      {entries.map((entry, index) => (
        <View key={entry.uuid} style={[s.row, index > 0 && s.divider]} testID={`court-entry-${entry.uuid}`}>
          {open === entry.uuid ? (
            <EntryForm caseUuid={record.case.uuid} kind={kind} entry={entry} onDone={() => setOpen(null)} />
          ) : (
            <EntryRow entry={entry} canManage={record.can_manage} onEdit={() => setOpen(entry.uuid)} onRemove={() => removeEntry.mutate(entry.uuid)} removing={removeEntry.isPending} />
          )}
        </View>
      ))}
      {open === 'new' ? (
        <EntryForm caseUuid={record.case.uuid} kind={kind} onDone={() => setOpen(null)} />
      ) : record.can_manage ? (
        <Button title={t(`courts.${copy}.add`)} variant="secondary" size="sm" icon={Plus} testID={`add-${copy}`} onPress={() => setOpen('new')} />
      ) : null}
    </Section>
  );
}

function EntryRow({ entry, canManage, onEdit, onRemove, removing }: { entry: CourtEntry; canManage: boolean; onEdit: () => void; onRemove: () => void; removing: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const url = entry.order_url;
  return (
    <>
      <Text weight="medium">{[formatDate(entry.entry_date, lang), entry.title].filter(Boolean).join(' · ')}</Text>
      <SourceBadge source={entry.source} providerLabel={entry.provider_label} />
      {entry.details ? <Text>{entry.details}</Text> : null}
      <Text variant="small">
        {[
          entry.judge,
          entry.next_date ? t('courts.history.nextDate', { date: formatDate(entry.next_date, lang) }) : null,
          entry.added_by ? t('courts.history.addedBy', { name: entry.added_by.name }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {url || entry.document ? (
        <View style={s.wrap}>
          {url ? <Button title={t('courts.orders.openLink')} variant="ghost" size="sm" iconRight={ExternalLink} onPress={() => void Linking.openURL(url)} /> : null}
          {entry.document ? (
            <Link href={documentRoutes.document(entry.document.uuid)} asChild>
              <Button title={entry.document.title} variant="ghost" size="sm" icon={FileText} />
            </Link>
          ) : null}
        </View>
      ) : null}
      {canManage && entry.editable ? (
        <View style={s.wrap}>
          <Button title={t('courts.history.edit')} variant="ghost" size="sm" icon={Pencil} testID={`edit-entry-${entry.uuid}`} onPress={onEdit} />
          <ConfirmAction
            label={t('courts.history.delete')}
            question={t('courts.history.deleteQuestion')}
            confirmLabel={t('courts.history.delete')}
            icon={Trash2}
            variant="danger"
            pending={removing}
            onConfirm={onRemove}
          />
        </View>
      ) : null}
    </>
  );
}

function EntryForm({ caseUuid, kind, entry, onDone }: { caseUuid: string; kind: CourtEntryKind; entry?: CourtEntry; onDone: () => void }) {
  const { t } = useTranslation();
  const { addEntry, updateEntry } = useCourtRecordMutations(caseUuid);
  const mutation = entry ? updateEntry : addEntry;
  const [date, setDate] = useState(entry?.entry_date ?? '');
  const [title, setTitle] = useState(entry?.title ?? '');
  const [details, setDetails] = useState(entry?.details ?? '');
  const [nextDate, setNextDate] = useState(entry?.next_date ?? '');
  const [judge, setJudge] = useState(entry?.judge ?? '');
  const [url, setUrl] = useState(entry?.order_url ?? '');
  const [local, setLocal] = useState<Record<string, string>>({});
  const server = fieldErrors(mutation.error);
  const errors = { ...server, ...local };
  const message = formError(mutation.error, t('practice.saveError'), t('auth.networkError'));
  const copy = kind === 'hearing' ? 'history' : 'orders';

  const submit = () => {
    const problems: Record<string, string> = {};
    if (!date) problems.entry_date = t('courts.history.dateRequired');
    if (kind === 'order' && url.trim() !== '' && !url.trim().startsWith('https://')) problems.order_url = t('courts.orders.linkInvalid');
    setLocal(problems);
    if (Object.keys(problems).length > 0) return;
    const input = {
      entry_date: date,
      title: blank(title),
      details: blank(details),
      judge: blank(judge),
      ...(kind === 'hearing' ? { next_date: blank(nextDate) } : { order_url: blank(url) }),
    };
    if (entry) updateEntry.mutate({ uuid: entry.uuid, ...input }, { onSuccess: onDone });
    else addEntry.mutate({ kind, ...input }, { onSuccess: onDone });
  };

  return (
    <View style={s.form} testID={`${copy}-form`}>
      {message && Object.keys(server).length === 0 ? <Notice tone="danger" message={message} /> : null}
      <DateField label={t(`courts.${copy}.date`)} value={date} onChange={setDate} error={errors.entry_date} testID="entry-date" />
      <TextField label={t(`courts.${copy}.entryTitle`)} value={title} maxLength={300} onChangeText={setTitle} error={errors.title} testID="entry-title" />
      {kind === 'hearing' ? (
        <DateField label={t('courts.history.next')} value={nextDate} onChange={setNextDate} error={errors.next_date} optional testID="entry-next-date" />
      ) : (
        <TextField
          label={t('courts.orders.link')}
          hint={t('courts.orders.linkHint')}
          value={url}
          maxLength={500}
          autoCapitalize="none"
          keyboardType="url"
          onChangeText={setUrl}
          error={errors.order_url}
          testID="entry-url"
        />
      )}
      <TextField label={t('courts.history.judge')} value={judge} maxLength={150} onChangeText={setJudge} error={errors.judge} />
      <TextField
        label={t(`courts.${copy}.details`)}
        value={details}
        maxLength={5000}
        multiline
        style={practiceStyles.multiline}
        onChangeText={setDetails}
        error={errors.details}
        testID="entry-details"
      />
      <View style={s.wrap}>
        <Button title={t('courts.record.save')} loading={mutation.isPending} testID="save-entry" onPress={submit} />
        <Button title={t('practice.cancel')} variant="ghost" onPress={onDone} />
      </View>
    </View>
  );
}
