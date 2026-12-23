import { Link, type Href } from 'expo-router';
import { ArrowRight, Briefcase, CalendarClock, Mail, Phone, Plus, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, type Tone } from '@/components/ui';
import { softTone } from '@/components/ui/tones';
import { useCurrentPractice } from '@/features/chambers/queries';
import { CaseStatusBadge, LinkRow } from '@/features/practice/components';
import { hearingRoutes } from '@/features/hearings/routes';
import { formatTime } from '@/lib/dates';
import { formatDate, relativeDay } from '@/features/practice/format';
import { practiceRoutes } from '@/features/practice/routes';
import { CategoryBadge, FileTile } from '@/features/documents/components';
import { documentRoutes } from '@/features/documents/routes';
import { formatDateTime, intlLocale } from './format';
import { tokens } from '@/theme/tokens';

import type {
  CaseStatusWidgetData,
  SharedDocumentsWidgetData,
  CasesWidgetData,
  HearingsWidgetData,
  MyAdvocatesWidgetData,
  MyCasesWidgetData,
  NextHearingWidgetData,
} from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/** Real counts from the API (Phase 05); a zero is a real zero. */
export function Figures({ items }: { items: { label: string; value: number; danger?: boolean }[] }) {
  return (
    <View style={styles.figures}>
      {items.map((item, index) => (
        <View
          key={item.label}
          style={[styles.figure, index > 0 && styles.figureDivider]}
          accessible
          accessibilityLabel={`${item.label}: ${item.value}`}
          testID={`figure-${item.label}`}
        >
          <Text variant="heading" weight="bold" tone={item.danger ? 'danger' : 'default'}>
            {item.value}
          </Text>
          <Text variant="caption" numberOfLines={1} style={styles.figureLabel}>
            {item.label}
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

/** A friendly empty state: an icon, the honest message and, when the person may, the button that fills it. */
function EmptyCta({ icon: Icon, message, cta }: { icon: LucideIcon; message: string; cta?: { label: string; href: Href } }) {
  return (
    <View style={styles.emptyCta}>
      <View style={styles.emptyIcon}>
        <Icon size={22} color={c.primary} />
      </View>
      <Text variant="small" style={styles.emptyText}>
        {message}
      </Text>
      {cta ? (
        <Link href={cta.href} asChild>
          <Button title={cta.label} variant="secondary" size="sm" icon={Plus} style={styles.centre} />
        </Link>
      ) : null}
    </View>
  );
}

/** Case counts: the total, a bar split by status and a legend (each figure readable on its own). */
function CaseBreakdown({ data }: { data: CasesWidgetData }) {
  const { t } = useTranslation();
  const parts = [
    { key: 'active', label: t('practice.status.active'), count: data.active, color: c.primary },
    { key: 'pending', label: t('practice.status.pending'), count: data.pending, color: c.warning },
    { key: 'closed', label: t('practice.status.closed'), count: data.closed, color: c.borderStrong },
  ];
  const total = t('dashboard.figures.total');
  return (
    <View style={styles.breakdown}>
      <View style={styles.breakdownTop}>
        <View accessible accessibilityLabel={`${total}: ${data.total}`} testID={`figure-${total}`} style={styles.breakdownTotal}>
          <Text style={styles.bigNumber} weight="bold">
            {data.total}
          </Text>
          <Text variant="caption">{total}</Text>
        </View>
        <View style={styles.legend}>
          {parts.map((part) => (
            <View key={part.key} style={styles.legendItem} accessible accessibilityLabel={`${part.label}: ${part.count}`} testID={`figure-${part.label}`}>
              <View style={[styles.legendDot, { backgroundColor: part.color }]} />
              <Text variant="caption" numberOfLines={1} style={styles.legendLabel}>
                {part.label}
              </Text>
              <Text variant="label" weight="bold">
                {part.count}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.bar} aria-hidden>
        {data.total > 0
          ? parts.filter((part) => part.count > 0).map((part) => <View key={part.key} style={[styles.barPart, { flex: part.count, backgroundColor: part.color }]} />)
          : null}
      </View>
    </View>
  );
}

/** Hearing counts as three tinted tiles; "Date passed" turns red only when there are some. */
function HearingFigures({ data }: { data: HearingsWidgetData }) {
  const { t } = useTranslation();
  const items: { label: string; value: number; tone: Tone }[] = [
    { label: t('practice.relative.today'), value: data.today, tone: 'primary' },
    { label: t('dashboard.figures.thisWeek'), value: data.this_week, tone: 'warning' },
    { label: t('dashboard.figures.overdue'), value: data.overdue, tone: data.overdue > 0 ? 'danger' : 'neutral' },
  ];
  return (
    <View style={styles.toneFigures}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[styles.toneFigure, { backgroundColor: softTone[item.tone].background }]}
          accessible
          accessibilityLabel={`${item.label}: ${item.value}`}
          testID={`figure-${item.label}`}
        >
          <Text style={[styles.bigNumber, { color: item.tone === 'neutral' ? c.foreground : softTone[item.tone].foreground }]} weight="bold">
            {item.value}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function AdvocateCases({ data }: { data: CasesWidgetData }) {
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  return (
    <>
      <CaseBreakdown data={data} />
      {data.recent.length === 0 ? (
        <EmptyCta
          icon={Briefcase}
          message={t('dashboard.widgets.cases.empty')}
          cta={can('cases.manage') ? { label: t('dashboard.quickActions.new_case'), href: practiceRoutes.newCase } : undefined}
        />
      ) : (
        <List>
          {data.recent.map((item, index) => (
            <LinkRow key={item.uuid} href={practiceRoutes.case(item.uuid)} first={index === 0} label={item.title}>
              <View style={styles.rowWithLead}>
                <View style={styles.avatar}>
                  <Text weight="bold" style={styles.avatarText}>
                    {initials(item.title)}
                  </Text>
                </View>
                <View style={styles.rowText}>
                  <Text weight="semibold" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {[item.case_number, item.clients.join(', '), item.next_hearing_date ? formatDate(item.next_hearing_date, i18n.language) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <CaseStatusBadge status={item.status} />
                </View>
              </View>
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

export function AdvocateHearings({ data }: { data: HearingsWidgetData }) {
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  return (
    <>
      <HearingFigures data={data} />
      {data.items.length === 0 ? (
        <EmptyCta
          icon={CalendarClock}
          message={t('dashboard.widgets.hearings.empty')}
          cta={can('hearings.manage') ? { label: t('dashboard.quickActions.schedule_hearing'), href: hearingRoutes.newHearing() } : undefined}
        />
      ) : (
        <List>
          {data.items.map((item, index) => (
            <LinkRow
              key={item.hearing_uuid ?? item.uuid}
              href={item.hearing_uuid ? hearingRoutes.hearing(item.hearing_uuid) : practiceRoutes.case(item.uuid)}
              first={index === 0}
              label={item.title}
            >
              <View style={styles.rowWithLead}>
                <DateBadge date={item.date} language={i18n.language} />
                <View style={styles.rowText}>
                  <Text weight="semibold" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {[item.case_number, item.court_name, item.courtroom, item.purpose].filter(Boolean).join(' · ')}
                  </Text>
                  <Text variant="label" tone="primary">
                    {[formatTime(item.time, i18n.language), relativeDay(item.date, t)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

/** Day and short month of a hearing date ("23", "DEC"), in a soft violet square. */
function DateBadge({ date, language }: { date: string; language: string | undefined }) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const month = new Intl.DateTimeFormat(intlLocale(language), { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  return (
    <View style={styles.dateBadge} accessible={false}>
      <Text weight="semibold" style={styles.dateMonth}>
        {month.toUpperCase()}
      </Text>
      <Text weight="bold" style={styles.dateDay}>
        {d}
      </Text>
    </View>
  );
}

/** Up to two initials of a case title ("Sharma v. State of UP" → "SS"), skipping "v." and "vs.". */
function initials(title: string): string {
  // Latin letters, digits and Devanagari; skips punctuation-led words and "v." / "vs.".
  const words = title.split(/\s+/).filter((word) => /^[A-Za-z0-9ऀ-ॿ]/.test(word) && !/^vs?\.?$/i.test(word));
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters.map((word) => word.charAt(0).toUpperCase()).join('') || '#';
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
  figures: { flexDirection: 'row', paddingVertical: tokens.space.sm + 4, borderRadius: 14, backgroundColor: c.background },
  figure: { flex: 1, minWidth: 0, alignItems: 'center', gap: tokens.space.xxs, paddingHorizontal: tokens.space.xs },
  figureDivider: { borderLeftWidth: 1, borderLeftColor: c.border },
  figureLabel: { textAlign: 'center' },
  bigNumber: { fontSize: 24, lineHeight: 30, color: c.foreground },
  toneFigures: { flexDirection: 'row', gap: tokens.space.sm },
  toneFigure: { flex: 1, minWidth: 0, gap: tokens.space.xxs, paddingVertical: tokens.space.sm + 4, paddingHorizontal: tokens.space.sm + 4, borderRadius: 14 },
  breakdown: { gap: tokens.space.sm + 4, padding: tokens.space.md, borderRadius: 14, backgroundColor: c.background },
  breakdownTop: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
  breakdownTotal: { minWidth: 64 },
  legend: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  legendDot: { width: 8, height: 8, borderRadius: 2 },
  legendLabel: { flex: 1, minWidth: 0 },
  centre: { alignSelf: 'center' },
  bar: { flexDirection: 'row', gap: 3, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.border },
  barPart: { height: 8, borderRadius: 4 },
  emptyCta: {
    alignItems: 'center',
    gap: tokens.space.sm + 2,
    paddingVertical: tokens.space.md + 4,
    paddingHorizontal: tokens.space.md,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.borderStrong,
  },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft },
  emptyText: { textAlign: 'center' },
  rowWithLead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  rowText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
  avatar: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
  avatarText: { fontSize: 14, color: c.accentStrong },
  dateBadge: { width: 46, height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft },
  dateMonth: { fontSize: 10, lineHeight: 12, color: c.primary },
  dateDay: { fontSize: 18, lineHeight: 22, color: c.primary },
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

