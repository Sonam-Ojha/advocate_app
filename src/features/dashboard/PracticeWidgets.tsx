import { Link, type Href } from 'expo-router';
import { ArrowRight, Mail, Phone, Sparkles } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Notice } from '@/components/ui';
import { aiRoutes } from '@/features/ai/routes';
import { CaseStatusBadge, LinkRow, PortalBadge, PriorityBadge } from '@/features/practice/components';
import { taskDue } from '@/features/hearings/components';
import { hearingRoutes, taskRoutes } from '@/features/hearings/routes';
import { formatTime } from '@/lib/dates';
import { formatDate, relativeDay } from '@/features/practice/format';
import { practiceRoutes } from '@/features/practice/routes';
import { CategoryBadge, FileTile } from '@/features/documents/components';
import { documentRoutes } from '@/features/documents/routes';
import { formatDateTime } from './format';
import { tokens } from '@/theme/tokens';

import type {
  CaseStatusWidgetData,
  DocumentsWidgetData,
  SharedDocumentsWidgetData,
  CasesWidgetData,
  ClientsWidgetData,
  HearingsWidgetData,
  LegalAiWidgetData,
  MyAdvocatesWidgetData,
  MyCasesWidgetData,
  NextHearingWidgetData,
  TasksWidgetData,
} from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/** Real counts from the API (Phase 05); a zero is a real zero. */
export function Figures({ items }: { items: { label: string; value: number; danger?: boolean }[] }) {
  return (
    <View style={styles.figures}>
      {items.map((item) => (
        <View key={item.label} style={styles.figure} accessible accessibilityLabel={`${item.label}: ${item.value}`} testID={`figure-${item.label}`}>
          <Text variant="caption">{item.label}</Text>
          <Text variant="title" tone={item.danger ? 'danger' : 'default'}>
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text variant="small">{children}</Text>
    </View>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <View style={styles.list}>{children}</View>;
}

export function ViewAll({ href }: { href: Href }) {
  const { t } = useTranslation();
  return (
    <Link href={href} asChild>
      <Button title={t('dashboard.viewAll')} variant="ghost" size="sm" iconRight={ArrowRight} style={styles.alignStart} />
    </Link>
  );
}

export function AdvocateCases({ data }: { data: CasesWidgetData }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Figures
        items={[
          { label: t('dashboard.figures.total'), value: data.total },
          { label: t('practice.status.active'), value: data.active },
          { label: t('practice.status.pending'), value: data.pending },
          { label: t('practice.status.closed'), value: data.closed },
        ]}
      />
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.cases.empty')}</EmptyLine>
      ) : (
        <List>
          {data.recent.map((item, index) => (
            <LinkRow key={item.uuid} href={practiceRoutes.case(item.uuid)} first={index === 0} label={item.title}>
              <Text weight="semibold" numberOfLines={1}>
                {item.title}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {[item.case_number, item.clients.join(', '), item.next_hearing_date ? formatDate(item.next_hearing_date, i18n.language) : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <CaseStatusBadge status={item.status} />
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

export function AdvocateHearings({ data }: { data: HearingsWidgetData }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Figures
        items={[
          { label: t('practice.relative.today'), value: data.today },
          { label: t('dashboard.figures.thisWeek'), value: data.this_week },
          { label: t('dashboard.figures.overdue'), value: data.overdue, danger: data.overdue > 0 },
        ]}
      />
      {data.items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.hearings.empty')}</EmptyLine>
      ) : (
        <List>
          {data.items.map((item, index) => (
            <LinkRow
              key={item.hearing_uuid ?? item.uuid}
              href={item.hearing_uuid ? hearingRoutes.hearing(item.hearing_uuid) : practiceRoutes.case(item.uuid)}
              first={index === 0}
              label={item.title}
            >
              <Text weight="semibold" numberOfLines={1}>
                {item.title}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {[item.case_number, item.court_name, item.courtroom, item.purpose].filter(Boolean).join(' · ')}
              </Text>
              <Text variant="label" tone="primary">
                {[formatDate(item.date, i18n.language), formatTime(item.time, i18n.language), relativeDay(item.date, t)].filter(Boolean).join(' · ')}
              </Text>
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

/** Advocate: open tasks, today's and overdue deadlines (Phase 07). */
export function AdvocateTasks({ data }: { data: TasksWidgetData }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Figures
        items={[
          { label: t('dashboard.widgets.tasks.open'), value: data.open },
          { label: t('practice.relative.today'), value: data.due_today },
          { label: t('tasks.overdue'), value: data.overdue, danger: data.overdue > 0 },
          { label: t('practice.priority.urgent'), value: data.urgent, danger: data.urgent > 0 },
        ]}
      />
      {data.items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.tasks.empty')}</EmptyLine>
      ) : (
        <List>
          {data.items.map((item, index) => (
            <LinkRow key={item.uuid} href={taskRoutes.task(item.uuid)} first={index === 0} label={item.title} testID={`dashboard-task-${item.uuid}`}>
              <Text weight="semibold" numberOfLines={1}>
                {item.title}
              </Text>
              <Text variant="caption" tone={item.overdue ? 'danger' : 'muted'} numberOfLines={1}>
                {[taskDue(item, t, i18n.language), item.case?.title].filter(Boolean).join(' · ')}
              </Text>
              <View style={styles.badges}>
                <PriorityBadge priority={item.priority} />
                {item.overdue ? <Badge tone="danger" label={t('tasks.overdue')} /> : null}
              </View>
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

export function AdvocateClients({ data }: { data: ClientsWidgetData }) {
  const { t } = useTranslation();
  return (
    <>
      <Text variant="small">{t('dashboard.widgets.clients.summary', { count: data.total, portal: data.with_portal })}</Text>
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.clients.empty')}</EmptyLine>
      ) : (
        <List>
          {data.recent.map((client, index) => (
            <LinkRow key={client.uuid} href={practiceRoutes.client(client.uuid)} first={index === 0} label={client.name}>
              <Text weight="semibold" numberOfLines={1}>
                {client.name}
              </Text>
              {client.phone ? <Text variant="caption">{client.phone}</Text> : null}
              <PortalBadge status={client.portal_status} />
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

export function ClientMyCases({ data }: { data: MyCasesWidgetData }) {
  const { t, i18n } = useTranslation();
  if (data.items.length === 0) {
    return <EmptyLine>{data.linked ? t('dashboard.widgets.my_cases.emptyLinked') : t('dashboard.widgets.my_cases.notLinked')}</EmptyLine>;
  }
  return (
    <List>
      {data.items.map((item, index) => (
        <LinkRow key={item.uuid} href={practiceRoutes.myCase(item.uuid)} first={index === 0} label={item.title}>
          <Text weight="semibold" numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {[item.case_number, item.court_name, item.next_hearing_date ? formatDate(item.next_hearing_date, i18n.language) : null].filter(Boolean).join(' · ')}
          </Text>
          <CaseStatusBadge status={item.status} />
        </LinkRow>
      ))}
    </List>
  );
}

export function ClientNextHearing({ data }: { data: NextHearingWidgetData }) {
  const { t, i18n } = useTranslation();
  if (!data.case) return <EmptyLine>{t('dashboard.widgets.next_hearing.empty')}</EmptyLine>;
  return (
    <Link href={practiceRoutes.myCase(data.case.uuid)} asChild>
      <HearingCard>
        <Text variant="title" tone="primary">
          {formatDate(data.case.date, i18n.language)}
        </Text>
        <Text weight="semibold">{[relativeDay(data.case.date, t), formatTime(data.case.time, i18n.language)].filter(Boolean).join(' · ')}</Text>
        <Text>{data.case.title}</Text>
        {data.case.court_name || data.case.courtroom ? (
          <Text variant="caption">{[data.case.court_name, data.case.courtroom].filter(Boolean).join(' · ')}</Text>
        ) : null}
        {data.case.purpose ? <Text variant="caption">{t('dashboard.widgets.next_hearing.purpose', { purpose: data.case.purpose })}</Text> : null}
      </HearingCard>
    </Link>
  );
}

/** Pressable child for `Link asChild` that builds its own style (web drops style functions). */
function HearingCard({ style: _linkStyle, ...props }: PressableProps) {
  return <Pressable accessibilityRole="link" {...props} style={({ pressed }) => [styles.hearing, pressed && styles.hearingPressed]} />;
}

export function ClientCaseStatus({ data }: { data: CaseStatusWidgetData }) {
  const { t } = useTranslation();
  return (
    <Figures
      items={[
        { label: t('practice.status.active'), value: data.active },
        { label: t('practice.status.pending'), value: data.pending },
        { label: t('practice.status.closed'), value: data.closed },
      ]}
    />
  );
}

export function ClientAdvocates({ data }: { data: MyAdvocatesWidgetData }) {
  const { t } = useTranslation();
  if (data.items.length === 0) return <EmptyLine>{t('dashboard.widgets.advocate.empty')}</EmptyLine>;
  return (
    <View style={styles.list}>
      {data.items.map((advocate, index) => (
        <View key={index} style={styles.advocate}>
          <Text weight="semibold">{advocate.name}</Text>
          {advocate.practice ? <Text variant="small">{advocate.practice}</Text> : null}
          {advocate.phone ? (
            <Button
              title={advocate.phone}
              variant="ghost"
              size="sm"
              icon={Phone}
              onPress={() => void Linking.openURL(`tel:${advocate.phone}`).catch(() => undefined)}
            />
          ) : null}
          {advocate.email ? (
            <Button
              title={advocate.email}
              variant="ghost"
              size="sm"
              icon={Mail}
              onPress={() => void Linking.openURL(`mailto:${advocate.email}`).catch(() => undefined)}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs + 2 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  flex: { flex: 1 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  figure: { flexGrow: 1, flexBasis: '22%', minWidth: 72, gap: tokens.space.xxs, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, backgroundColor: c.background },
  empty: {
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.border,
    backgroundColor: c.background,
  },
  list: { marginHorizontal: -tokens.space.lg },
  hearingPressed: { borderColor: c.primary },
  hearing: { borderWidth: 1, borderColor: c.primarySoft, gap: tokens.space.xxs, padding: tokens.space.md, borderRadius: tokens.radius.control, backgroundColor: c.primarySoft },
  advocate: { gap: tokens.space.xxs, paddingHorizontal: tokens.space.lg },
  alignStart: { alignSelf: 'flex-start' },
}));

type RecentDocument = { uuid: string; title: string; category: string; extension: string | null; case: { uuid: string; title: string } };

function RecentDocuments({ items, href, date }: { items: RecentDocument[]; href: (uuid: string) => Href; date: (item: RecentDocument) => string | null }) {
  const { i18n } = useTranslation();
  return (
    <List>
      {items.map((item, index) => (
        <LinkRow key={item.uuid} href={href(item.uuid)} first={index === 0} label={item.title}>
          <View style={styles.docRow}>
            <FileTile extension={item.extension} />
            <View style={styles.flex}>
              <Text weight="semibold" numberOfLines={1}>
                {item.title}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {[item.case.title, formatDateTime(date(item), i18n.language)].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          <CategoryBadge category={item.category} />
        </LinkRow>
      ))}
    </List>
  );
}

/** Advocate: document totals and the latest uploads and scans (Phase 06). */
export function AdvocateDocuments({ data }: { data: DocumentsWidgetData }) {
  const { t } = useTranslation();
  return (
    <>
      <Figures
        items={[
          { label: t('dashboard.figures.total'), value: data.total },
          { label: t('dashboard.widgets.documents.thisWeek'), value: data.this_week },
          { label: t('dashboard.widgets.documents.shared'), value: data.shared },
        ]}
      />
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.documents.empty')}</EmptyLine>
      ) : (
        <RecentDocuments items={data.recent} href={documentRoutes.document} date={(item) => (item as DocumentsWidgetData['recent'][number]).created_at} />
      )}
    </>
  );
}

/** Client: documents the advocate shared (Phase 06). */
export function ClientSharedDocuments({ data }: { data: SharedDocumentsWidgetData }) {
  const { t } = useTranslation();
  if (data.recent.length === 0) return <EmptyLine>{t('dashboard.widgets.shared_documents.empty')}</EmptyLine>;
  return (
    <>
      <Text variant="small">{t('dashboard.widgets.shared_documents.summary', { count: data.total })}</Text>
      <RecentDocuments items={data.recent} href={documentRoutes.myDocument} date={(item) => (item as SharedDocumentsWidgetData['recent'][number]).updated_at} />
    </>
  );
}

/**
 * Advocate: Legal AI assistant (Phase 09): why it cannot answer (if so), real
 * conversation and request counts, recent conversations and "Ask Legal AI".
 */
export function AdvocateLegalAi({ data }: { data: LegalAiWidgetData }) {
  const { t, i18n } = useTranslation();
  // Consent is given on the assistant's home screen; a disabled or unconfigured assistant offers no button.
  const target = data.available ? aiRoutes.newConversation : data.reason === 'consent_required' ? aiRoutes.home : null;
  return (
    <>
      {!data.available ? <Notice tone="warning" message={t(`ai.unavailable.${data.reason ?? 'not_configured'}`)} testID="widget-legal-ai-unavailable" /> : null}
      <Figures
        items={[
          { label: t('dashboard.widgets.legal_ai.conversations'), value: data.conversations },
          { label: t('dashboard.widgets.legal_ai.today'), value: data.requests_today },
        ]}
      />
      <Text variant="small" testID="widget-legal-ai-limit">
        {data.daily_request_limit === null
          ? t('dashboard.widgets.legal_ai.noLimit')
          : t('dashboard.widgets.legal_ai.limit', { count: data.daily_request_limit })}
      </Text>
      {data.recent.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.legal_ai.empty')}</EmptyLine>
      ) : (
        <List>
          {data.recent.map((item, index) => (
            <LinkRow key={item.uuid} href={aiRoutes.conversation(item.uuid)} first={index === 0} label={item.title} testID={`widget-ai-${item.uuid}`}>
              <Text weight="semibold" numberOfLines={1}>
                {item.title}
              </Text>
              {item.last_message_at ? <Text variant="caption">{formatDateTime(item.last_message_at, i18n.language)}</Text> : null}
            </LinkRow>
          ))}
        </List>
      )}
      {target ? (
        <Link href={target} asChild>
          <Button
            title={data.available ? t('dashboard.quickActions.ask_legal_ai') : t('dashboard.widgets.legal_ai.open')}
            icon={Sparkles}
            size="sm"
            style={styles.alignStart}
            testID="widget-ask-legal-ai"
          />
        </Link>
      ) : null}
    </>
  );
}
