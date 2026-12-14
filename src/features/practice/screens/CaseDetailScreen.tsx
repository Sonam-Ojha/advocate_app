import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, CalendarClock, Eye, History, Lock, MessageSquare, Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, DateField, EmptyState, Notice, SegmentedControl, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { AskAiAboutCase } from '@/features/ai/EntryPoints';
import { MessageAboutCase } from '@/features/chat/EntryPoints';
import { CaseCourtSection } from '@/features/courts/CaseCourtSection';
import { CaseDocumentsSection } from '@/features/documents/CaseDocumentsSection';
import { CaseHearingsSection, CaseTasksSection } from '@/features/hearings/CaseSections';
import { CaseTeamSection } from '@/features/chambers/AssignmentSections';
import { useCurrentPractice } from '@/features/chambers/queries';
import { tokens } from '@/theme/tokens';

import {
  ArchivedBadge,
  CaseStatusBadge,
  ConfirmAction,
  DetailRows,
  Pager,
  PriorityBadge,
  QueryState,
  Section,
  VisibilityBadge,
  practiceStyles as s,
} from '../components';
import { daysUntil, formatDate, relativeDay, todayIso } from '../format';
import { useAddTimelineEvent, useCase, useCaseArchive, useCaseNotes, useCaseTimeline, useNoteMutations } from '../queries';
import { TimelineEntries } from '../TimelineEntries';
import type { CaseNote, LegalCase, NoteVisibility } from '../types';
import { practiceRoutes } from '../routes';

type Tab = 'overview' | 'hearings' | 'court' | 'tasks' | 'documents' | 'notes' | 'timeline';
const TABS: Tab[] = ['overview', 'hearings', 'court', 'tasks', 'documents', 'notes', 'timeline'];

/** Advocate: one case — overview, hearings, tasks, documents, notes (private or shared with the client) and the timeline. */
export function CaseDetailScreen() {
  const { uuid = '', tab: initialTab } = useLocalSearchParams<{ uuid: string; tab?: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const query = useCase(uuid);
  const archive = useCaseArchive(uuid);
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? (initialTab as Tab) : 'overview');
  const data = query.data;

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('practice.cases.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const record = data.case;
  const overdue = record.next_hearing_date && record.status !== 'closed' && daysUntil(record.next_hearing_date) < 0;
  // Phase 08: case changes, notes and timeline events need cases.manage in the selected practice.
  const canManage = can('cases.manage');

  return (
    <Screen testID="case-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: record.case_number ?? t('practice.cases.title') }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {record.title}
        </Text>
        <View style={s.wrapRow}>
          <CaseStatusBadge status={record.status} />
          <PriorityBadge priority={record.priority} />
          {record.archived ? <ArchivedBadge /> : null}
        </View>
        {record.case_number || record.cnr_number ? <Text variant="small">{[record.case_number, record.cnr_number].filter(Boolean).join(' · ')}</Text> : null}
      </View>

      {record.archived ? <Notice tone="warning" message={t('practice.cases.archivedNotice')} /> : null}

      <Card testID="next-hearing">
        <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
          <CalendarClock size={20} color={overdue ? tokens.color.dangerStrong : tokens.color.primary} />
          <View style={s.flex}>
            <Text variant="label" weight="semibold">
              {t('practice.cases.nextHearing')}
            </Text>
            <Text variant="small" tone={overdue ? 'danger' : 'muted'}>
              {record.next_hearing_date
                ? `${formatDate(record.next_hearing_date, i18n.language)} · ${relativeDay(record.next_hearing_date, t)}${overdue ? ` · ${t('practice.cases.overdueHint')}` : ''}`
                : t('practice.cases.noHearing')}
            </Text>
          </View>
        </View>
      </Card>

      <AskAiAboutCase caseUuid={record.uuid} />
      <MessageAboutCase caseUuid={record.uuid} role="advocate" />

      {canManage ? (
      <View style={s.wrapRow}>
        {record.archived ? (
          <ConfirmAction
            label={t('practice.restore')}
            question={t('practice.cases.restoreConfirm')}
            confirmLabel={t('practice.restore')}
            icon={ArchiveRestore}
            pending={archive.isPending}
            onConfirm={() => archive.mutate(false)}
          />
        ) : (
          <>
            <Link href={practiceRoutes.editCase(record.uuid)} asChild>
              <Button title={t('practice.edit')} size="sm" icon={Pencil} testID="edit-case" />
            </Link>
            <ConfirmAction
              label={t('practice.archive')}
              question={t('practice.cases.archiveConfirm')}
              confirmLabel={t('practice.archive')}
              icon={Archive}
              variant="danger"
              pending={archive.isPending}
              onConfirm={() => archive.mutate(true)}
            />
          </>
        )}
      </View>
      ) : null}

      <SegmentedControl<Tab>
        label={t('practice.cases.detailSections')}
        value={tab}
        onChange={setTab}
        testID="case-tabs"
        scrollable
        options={[
          { value: 'overview', label: t('practice.cases.tabOverview') },
          { value: 'hearings', label: `${t('hearings.case.tab')} (${data.counts.hearings ?? 0})` },
          { value: 'court', label: t('courts.record.tab') },
          { value: 'tasks', label: `${t('tasks.case.tab')} (${data.counts.tasks ?? 0})` },
          { value: 'documents', label: `${t('documents.case.tab')} (${data.counts.documents ?? 0})` },
          { value: 'notes', label: `${t('practice.cases.tabNotes')} (${data.counts.notes})` },
          { value: 'timeline', label: `${t('practice.cases.tabTimeline')} (${data.counts.timeline})` },
        ]}
      />

      {tab === 'overview' ? <Overview record={record} /> : null}
      {tab === 'hearings' ? <CaseHearingsSection caseUuid={record.uuid} readOnly={record.archived || !can('hearings.manage')} /> : null}
      {tab === 'court' ? <CaseCourtSection caseUuid={record.uuid} /> : null}
      {tab === 'tasks' ? <CaseTasksSection caseUuid={record.uuid} readOnly={record.archived} /> : null}
      {tab === 'documents' ? <CaseDocumentsSection caseUuid={record.uuid} readOnly={record.archived || !can('documents.upload')} total={data.counts.documents} /> : null}
      {tab === 'notes' ? <Notes caseUuid={record.uuid} readOnly={record.archived || !canManage} /> : null}
      {tab === 'timeline' ? <Timeline caseUuid={record.uuid} readOnly={record.archived || !canManage} /> : null}
    </Screen>
  );
}

function Overview({ record }: { record: LegalCase }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Section title={t('practice.cases.sectionCase')}>
        <DetailRows
          items={[
            { label: t('practice.cases.caseNumber'), value: record.case_number },
            { label: t('practice.cases.cnr'), value: record.cnr_number },
            { label: t('practice.cases.category'), value: t(`practice.category.${record.category}`) },
            { label: t('practice.cases.caseType'), value: record.case_type },
            { label: t('practice.cases.filingYear'), value: record.filing_year },
            { label: t('practice.cases.filedOn'), value: formatDate(record.filed_on, i18n.language) },
            { label: t('practice.cases.court'), value: [record.court_name, record.court_location].filter(Boolean).join(', ') },
            { label: t('practice.cases.judge'), value: record.judge_name },
            { label: t('practice.cases.advocate'), value: record.advocate?.name },
          ]}
        />
      </Section>
      <CaseTeamSection record={record} />
      <Section title={t('practice.cases.sectionClients')} testID="case-clients">
        {(record.clients ?? []).map((client) => (
          <Link key={client.uuid} href={practiceRoutes.client(client.uuid)} asChild>
            <Text tone="primary" weight="semibold" accessibilityRole="link">
              {client.name}
              {client.phone ? <Text variant="small">{`  ${client.phone}`}</Text> : null}
            </Text>
          </Link>
        ))}
      </Section>
      <Section title={t('practice.cases.sectionParties')}>
        <DetailRows
          items={[
            { label: t('practice.cases.petitioner'), value: record.petitioner },
            { label: t('practice.cases.respondent'), value: record.respondent },
            { label: t('practice.cases.clientSide'), value: record.client_side ? t(`practice.clientSide.${record.client_side}`) : null },
            { label: t('practice.cases.opposingAdvocate'), value: record.opposing_advocate },
          ]}
        />
      </Section>
      <Section title={t('practice.cases.sectionActs')} testID="case-acts">
        {(record.acts ?? []).length === 0 ? (
          <Text variant="small">{t('practice.cases.noActs')}</Text>
        ) : (
          (record.acts ?? []).map((act, index) => (
            <View key={index}>
              <Text weight="semibold">{act.act}</Text>
              {act.sections ? <Text variant="small">{t('practice.cases.sectionsValue', { sections: act.sections })}</Text> : null}
            </View>
          ))
        )}
      </Section>
      {record.description ? (
        <Section title={t('practice.cases.descriptionLabel')}>
          <Text>{record.description}</Text>
        </Section>
      ) : null}
    </>
  );
}

function Notes({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const notes = useCaseNotes(caseUuid, page);
  const { create, update, remove } = useNoteMutations(caseUuid);
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<NoteVisibility>('private');
  const [editing, setEditing] = useState<string | null>(null);
  const errors = fieldErrors(create.error);
  const message = formError(create.error ?? update.error ?? remove.error, t('practice.saveError'), t('auth.networkError'));
  const visibilityOptions = [
    { value: 'private' as const, label: t('practice.notes.private'), icon: Lock },
    { value: 'client' as const, label: t('practice.notes.visibleToClient'), icon: Eye },
  ];

  return (
    <>
      {!readOnly ? (
        <Section title={t('practice.notes.add')} description={t('practice.notes.hint')}>
          <TextField label={t('practice.notes.body')} value={body} onChangeText={setBody} error={errors.body} multiline style={s.multiline} />
          <SegmentedControl<NoteVisibility> label={t('practice.notes.visibility')} value={visibility} onChange={setVisibility} options={visibilityOptions} />
          <Button
            title={t('practice.notes.save')}
            loading={create.isPending}
            disabled={body.trim() === ''}
            onPress={() => create.mutate({ body, visibility }, { onSuccess: () => setBody('') })}
            testID="save-note"
          />
        </Section>
      ) : null}
      {message ? <Notice tone="danger" message={message} /> : null}
      <QueryState isPending={notes.isPending} isError={notes.isError} error={notes.error} retrying={notes.isFetching} skeleton="detail" onRetry={() => void notes.refetch()} />
      {notes.data ? (
        notes.data.items.length === 0 ? (
          <Card>
            <EmptyState icon={MessageSquare} title={t('practice.notes.emptyTitle')} description={t('practice.notes.empty')} />
          </Card>
        ) : (
          notes.data.items.map((note) =>
            editing === note.uuid ? (
              <NoteEditor
                key={note.uuid}
                note={note}
                pending={update.isPending}
                onCancel={() => setEditing(null)}
                onSave={(input) => update.mutate({ uuid: note.uuid, ...input }, { onSuccess: () => setEditing(null) })}
              />
            ) : (
              <Card key={note.uuid} testID={`note-${note.uuid}`}>
                <View style={s.between}>
                  <Text variant="caption" style={s.flex}>
                    {note.author?.name} · {formatDateTime(note.created_at, i18n.language)}
                  </Text>
                  <VisibilityBadge visibility={note.visibility} />
                </View>
                <Text>{note.body}</Text>
                {note.can_edit && !readOnly ? (
                  <View style={s.wrapRow}>
                    <Button title={t('practice.edit')} variant="ghost" size="sm" icon={Pencil} onPress={() => setEditing(note.uuid)} />
                    <ConfirmAction
                      label={t('practice.delete')}
                      question={t('practice.notes.deleteConfirm')}
                      confirmLabel={t('practice.delete')}
                      icon={Trash2}
                      variant="danger"
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(note.uuid)}
                    />
                  </View>
                ) : null}
              </Card>
            ),
          )
        )
      ) : null}
      {notes.data ? <Pager pagination={notes.data.pagination} onChange={setPage} /> : null}
    </>
  );
}

function NoteEditor({
  note,
  pending,
  onCancel,
  onSave,
}: {
  note: CaseNote;
  pending: boolean;
  onCancel: () => void;
  onSave: (input: { body: string; visibility: NoteVisibility }) => void;
}) {
  const { t } = useTranslation();
  const [body, setBody] = useState(note.body);
  const [visibility, setVisibility] = useState(note.visibility);
  return (
    <Card>
      <TextField label={t('practice.notes.body')} value={body} onChangeText={setBody} multiline style={s.multiline} />
      <SegmentedControl<NoteVisibility>
        label={t('practice.notes.visibility')}
        value={visibility}
        onChange={setVisibility}
        options={[
          { value: 'private', label: t('practice.notes.private'), icon: Lock },
          { value: 'client', label: t('practice.notes.visibleToClient'), icon: Eye },
        ]}
      />
      <View style={s.wrapRow}>
        <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={onCancel} />
        <Button title={t('practice.saveChanges')} size="sm" loading={pending} disabled={body.trim() === ''} onPress={() => onSave({ body, visibility })} />
      </View>
    </Card>
  );
}

function Timeline({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const timeline = useCaseTimeline(caseUuid, page);
  const add = useAddTimelineEvent(caseUuid);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [description, setDescription] = useState('');
  const [visible, setVisible] = useState(false);
  const errors = fieldErrors(add.error);
  const message = formError(add.error, t('practice.saveError'), t('auth.networkError'));

  const submit = () =>
    add.mutate(
      { title: title.trim(), description: description.trim() || null, occurred_on: date, client_visible: visible },
      {
        onSuccess: () => {
          setTitle('');
          setDescription('');
          setVisible(false);
        },
      },
    );

  return (
    <>
      {!readOnly ? (
        <Section title={t('practice.timeline.addEvent')} description={t('practice.timeline.addHint')}>
          <TextField label={t('practice.timeline.eventTitle')} value={title} onChangeText={setTitle} error={errors.title} />
          <DateField label={t('practice.timeline.eventDate')} value={date} onChange={setDate} error={errors.occurred_on} testID="event-date" />
          <TextField label={t('practice.timeline.eventDescription')} value={description} onChangeText={setDescription} multiline />
          <View style={s.between}>
            <Text variant="label" style={s.flex}>
              {t('practice.timeline.showToClient')}
            </Text>
            <Switch
              value={visible}
              onValueChange={setVisible}
              accessibilityLabel={t('practice.timeline.showToClient')}
              trackColor={{ true: tokens.color.primary, false: tokens.color.border }}
            />
          </View>
          {message ? <Notice tone="danger" message={message} /> : null}
          <Button title={t('practice.timeline.save')} loading={add.isPending} disabled={title.trim() === ''} onPress={submit} testID="save-event" />
        </Section>
      ) : null}
      <QueryState isPending={timeline.isPending} isError={timeline.isError} error={timeline.error} retrying={timeline.isFetching} skeleton="detail" onRetry={() => void timeline.refetch()} />
      {timeline.data ? (
        timeline.data.items.length === 0 ? (
          <Card>
            <EmptyState icon={History} title={t('practice.timeline.emptyTitle')} />
          </Card>
        ) : (
          <Section title={t('practice.timeline.title')} description={t('practice.timeline.description')}>
            <TimelineEntries items={timeline.data.items} showVisibility />
          </Section>
        )
      ) : null}
      {timeline.data ? <Pager pagination={timeline.data.pagination} onChange={setPage} /> : null}
    </>
  );
}
