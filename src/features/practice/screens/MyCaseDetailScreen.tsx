import { Stack, useLocalSearchParams } from 'expo-router';
import { CalendarClock, Mail, Phone } from 'lucide-react-native';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { MessageAboutCase } from '@/features/chat/EntryPoints';
import { formatDateTime } from '@/features/dashboard/format';
import { ClientDocumentRow } from '@/features/documents/components';
import { ClientCaseHearings } from '@/features/hearings/CaseSections';
import { tokens } from '@/theme/tokens';

import { CaseStatusBadge, DetailRows, QueryState, Section, practiceStyles as s } from '../components';
import { formatDate, relativeDay } from '../format';
import { useMyCase } from '../queries';
import { TimelineEntries } from '../TimelineEntries';

/** Client portal: one case — details, shared documents, notes and updates shared by the advocate, and the advocate's contact details. */
export function MyCaseDetailScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const query = useMyCase(uuid);
  const data = query.data;

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('practice.myCases.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  const record = data.case;
  const lang = i18n.language;

  return (
    <Screen testID="my-case-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: record.case_number ?? t('practice.myCases.title') }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {record.title}
        </Text>
        <View style={s.wrapRow}>
          <CaseStatusBadge status={record.status} />
          {record.case_number || record.cnr_number ? <Text variant="small">{[record.case_number, record.cnr_number].filter(Boolean).join(' · ')}</Text> : null}
        </View>
      </View>

      <MessageAboutCase caseUuid={record.uuid} role="client" />

      <Card testID="next-hearing">
        <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
          <CalendarClock size={20} color={tokens.color.primary} />
          <View style={s.flex}>
            <Text variant="label" weight="semibold">
              {t('practice.cases.nextHearing')}
            </Text>
            <Text variant="small">
              {record.next_hearing_date ? `${formatDate(record.next_hearing_date, lang)} · ${relativeDay(record.next_hearing_date, t)}` : t('practice.cases.noHearing')}
            </Text>
          </View>
        </View>
      </Card>

      <Section title={t('practice.cases.sectionCase')}>
        <DetailRows
          items={[
            { label: t('practice.cases.court'), value: [record.court_name, record.court_location].filter(Boolean).join(', ') },
            { label: t('practice.cases.judge'), value: record.judge_name },
            { label: t('practice.cases.caseType'), value: record.case_type },
            { label: t('practice.cases.category'), value: t(`practice.category.${record.category}`) },
            { label: t('practice.cases.petitioner'), value: record.petitioner },
            { label: t('practice.cases.respondent'), value: record.respondent },
            { label: t('practice.cases.opposingAdvocate'), value: record.opposing_advocate },
            { label: t('practice.cases.filedOn'), value: formatDate(record.filed_on, lang) },
            {
              label: t('practice.cases.sectionActs'),
              value: (record.acts ?? []).map((a) => (a.sections ? `${a.act} — ${a.sections}` : a.act)).join('\n'),
            },
          ]}
        />
      </Section>

      <ClientCaseHearings caseUuid={record.uuid} />

      <Section title={t('documents.client.caseTitle')} description={t('documents.client.caseHint')} testID="shared-documents">
        {(data.documents ?? []).length === 0 ? (
          <Text variant="small">{t('documents.client.caseEmpty')}</Text>
        ) : (
          <View style={s.listCard}>
            {data.documents.map((item, index) => (
              <ClientDocumentRow key={item.uuid} item={item} first={index === 0} showCase={false} />
            ))}
          </View>
        )}
      </Section>

      <Section title={t('practice.myCases.notesTitle')} description={t('practice.myCases.notesHint')} testID="shared-notes">
        {data.notes.length === 0 ? (
          <Text variant="small">{t('practice.myCases.noNotes')}</Text>
        ) : (
          data.notes.map((note) => (
            <View key={note.uuid} style={s.gap}>
              <Text variant="caption">
                {note.author?.name} · {formatDateTime(note.created_at, lang)}
              </Text>
              <Text>{note.body}</Text>
            </View>
          ))
        )}
      </Section>

      <Section title={t('practice.myCases.updatesTitle')}>
        {data.timeline.length === 0 ? <Text variant="small">{t('practice.myCases.noUpdates')}</Text> : <TimelineEntries items={data.timeline} />}
      </Section>

      {record.advocate ? (
        <Section title={t('practice.myCases.advocateTitle')} testID="my-advocate">
          <Text weight="semibold">{record.advocate.name}</Text>
          {record.advocate.practice ? <Text variant="small">{record.advocate.practice}</Text> : null}
          <View style={s.wrapRow}>
            {record.advocate.phone ? (
              <Button
                title={record.advocate.phone}
                variant="secondary"
                size="sm"
                icon={Phone}
                onPress={() => void Linking.openURL(`tel:${record.advocate?.phone}`).catch(() => undefined)}
              />
            ) : null}
            {record.advocate.email ? (
              <Button
                title={record.advocate.email}
                variant="secondary"
                size="sm"
                icon={Mail}
                onPress={() => void Linking.openURL(`mailto:${record.advocate?.email}`).catch(() => undefined)}
              />
            ) : null}
          </View>
        </Section>
      ) : null}
    </Screen>
  );
}
