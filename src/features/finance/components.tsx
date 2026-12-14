/** Shared pieces of the fees and finance screens (Phase 13). */
import { Link, type Href } from 'expo-router';
import { ChevronRight, FileUp, ShieldOff, Trash2, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text, type TextTone } from '@/components/Text';
import { Badge, Button, Card, DonutChart, EmptyState, IconTile, TextField, type ChartDatum, type Tone } from '@/components/ui';
import { LoadState, type SkeletonPreset } from '@/components/ui/States';
import { useCurrentPractice } from '@/features/chambers/queries';
import { FileTile, IconAction } from '@/features/documents/components';
import { pickDocuments } from '@/features/documents/files';
import { extensionOf, formatBytes } from '@/features/documents/format';
import type { PickedFile } from '@/features/documents/types';
import { ChoiceChips, practiceStyles as s } from '@/features/practice/components';
import { ApiError } from '@/lib/api/client';
import { tokens } from '@/theme/tokens';

import { categoryLabel, feeBadge, formatMoney, monthLabel, monthName } from './format';
import type { CategoryAmount, Fee, MonthFigures, PeriodParams, ReportPeriod } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;
/** Share of a chart row (percent) the longest bar may take. */
const BAR_SHARE = 55;

/** The server refused the practice's finances to this member (403 `permission_denied`). */
export function isPermissionDenied(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === 'permission_denied';
}

/** Honest state for a member who may not see the money of the selected practice. */
export function NoFinanceAccess() {
  const { t } = useTranslation();
  return (
    <Card testID="finance-no-access">
      <EmptyState icon={ShieldOff} tone="neutral" title={t('finance.noAccess.title')} description={t('finance.noAccess.description')} />
    </Card>
  );
}

/**
 * What a finance screen shows instead of its content: the no-permission state
 * (the member's permissions say so, or the server answered 403), a skeleton, or
 * the matching failure state (subscription, offline, error with retry). Null when
 * the data can be shown.
 */
export function FinanceState({
  query,
  skeleton = 'rows',
}: {
  query: { isPending: boolean; isError: boolean; isFetching?: boolean; error: unknown; refetch: () => unknown; data?: unknown };
  skeleton?: SkeletonPreset;
}) {
  const { can } = useCurrentPractice();
  if (isPermissionDenied(query.error) || (!can('finances.view') && !query.data)) return <NoFinanceAccess />;
  return (
    <LoadState
      isPending={query.isPending}
      isError={query.isError && !query.data}
      error={query.error}
      retrying={query.isFetching}
      skeleton={skeleton}
      onRetry={() => void query.refetch()}
    />
  );
}

/** True when a finance screen may show its data (loaded, and not refused by the server since). */
export function financeReady(query: { data?: unknown; error: unknown }): boolean {
  return Boolean(query.data) && !isPermissionDenied(query.error);
}

/** True when the member may change the practice's finances (the server still decides on every write). */
export function useCanManageFinance(serverSays: boolean | undefined): boolean {
  const { can } = useCurrentPractice();
  return can('finances.manage') && serverSays !== false;
}

export function FeeStatusBadge({ fee }: { fee: Pick<Fee, 'status' | 'payment_status'> }) {
  const { t } = useTranslation();
  const badge = feeBadge(fee);
  return <Badge tone={badge.tone} label={t(`finance.feeStatus.${badge.key}`)} testID="fee-status" />;
}

/** Rupee amount field: digits with at most two decimals (validated by the form with `parseRupees`). */
export function MoneyField({
  label,
  value,
  onChangeText,
  hint,
  error,
  editable,
  testID,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  hint?: string;
  error?: string;
  editable?: boolean;
  testID?: string;
}) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={onChangeText}
      hint={hint}
      error={error}
      editable={editable}
      keyboardType="decimal-pad"
      inputMode="decimal"
      autoCorrect={false}
      placeholder="0.00"
      testID={testID}
    />
  );
}

export interface Stat {
  key: string;
  label: string;
  value: string;
  tone?: TextTone;
  note?: string;
}

/** Figures from the server, two to a row (they wrap to one on a narrow phone). */
export function StatGrid({ items, testID }: { items: Stat[]; testID?: string }) {
  return (
    <View style={styles.stats} testID={testID}>
      {items.map((item) => (
        <View key={item.key} style={styles.stat} accessible accessibilityLabel={`${item.label}: ${item.value}`} testID={`stat-${item.key}`}>
          <Text variant="caption">{item.label}</Text>
          <Text variant="heading" tone={item.tone ?? 'default'}>
            {item.value}
          </Text>
          {item.note ? <Text variant="caption">{item.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** Label on the left, amount on the right (totals of an invoice, a payment, a report). */
export function AmountRow({ label, value, strong, tone, testID }: { label: string; value: string; strong?: boolean; tone?: TextTone; testID?: string }) {
  return (
    <View style={styles.amountRow}>
      <Text variant={strong ? 'body' : 'small'} weight={strong ? 'semibold' : undefined} style={s.flex}>
        {label}
      </Text>
      <Text weight={strong ? 'semibold' : 'medium'} tone={tone ?? 'default'} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

/**
 * Monthly income against expenses as horizontal bars drawn from plain views,
 * scaled to the largest amount. Every bar carries its amount as text, and each
 * month is read out as one sentence, so nothing depends on colour or on sight.
 */
export function MonthlyChart({ months, currency, testID = 'monthly-chart' }: { months: MonthFigures[]; currency: string; testID?: string }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, currency, i18n.language);
  const largest = months.reduce((max, month) => Math.max(max, month.income_minor, month.expense_minor), 0);
  // The longest bar takes a little over half of the row, so its amount always fits beside it.
  const width = (minor: number) => (largest > 0 && minor > 0 ? Math.max(1, Math.round((minor / largest) * BAR_SHARE)) : 0);

  if (largest === 0) return <Text variant="small">{t('finance.chart.empty')}</Text>;

  return (
    <View style={s.gap} accessibilityLabel={t('finance.chart.title')} testID={testID}>
      <View style={s.wrapRow}>
        <View style={styles.legend}>
          <View style={[styles.swatch, styles.income]} />
          <Text variant="caption">{t('finance.chart.income')}</Text>
        </View>
        <View style={styles.legend}>
          <View style={[styles.swatch, styles.expense]} />
          <Text variant="caption">{t('finance.chart.expense')}</Text>
        </View>
      </View>
      {months.map((month) => (
        <View
          key={month.month}
          style={styles.month}
          accessible
          accessibilityLabel={t('finance.chart.monthLabel', {
            month: monthName(month.month, i18n.language),
            income: money(month.income_minor),
            expense: money(month.expense_minor),
          })}
          testID={`chart-month-${month.month}`}
        >
          <Text variant="caption" style={styles.monthName}>
            {monthLabel(month.month, i18n.language)}
          </Text>
          <View style={styles.bars}>
            <View style={styles.barRow}>
              <View style={[styles.bar, styles.income, { width: `${width(month.income_minor)}%` }]} testID={`bar-income-${month.month}`} />
              <Text variant="caption" tone="default">
                {money(month.income_minor)}
              </Text>
            </View>
            <View style={styles.barRow}>
              <View style={[styles.bar, styles.expense, { width: `${width(month.expense_minor)}%` }]} testID={`bar-expense-${month.month}`} />
              <Text variant="caption" tone="default">
                {money(month.expense_minor)}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Largest categories shown on their own in a donut; the rest are added up as "Other". */
const DONUT_SLICES = 5;

/**
 * Share of each category in a period's income or expenses (Phase 15 charts): the server's
 * amounts only, the five largest on their own and the rest as "Other". Nothing is drawn when
 * there are no amounts; every slice is in the legend with its amount, and the chart reads as
 * one sentence to screen readers.
 */
export function CategoryDonut({ title, rows, currency, testID }: { title: string; rows: CategoryAmount[]; currency: string; testID?: string }) {
  const { t, i18n } = useTranslation();
  const positive = rows.filter((row) => row.amount_minor > 0).sort((a, b) => b.amount_minor - a.amount_minor);
  if (positive.length === 0) return null;
  const head = positive.slice(0, DONUT_SLICES);
  const rest = positive.slice(DONUT_SLICES).reduce((sum, row) => sum + row.amount_minor, 0);
  const data: ChartDatum[] = head.map((row) => ({ label: categoryLabel(row.category, row.custom_category, t), value: row.amount_minor }));
  if (rest > 0) data.push({ label: t('finance.chart.other'), value: rest, color: 'mutedStrong' });
  const total = positive.reduce((sum, row) => sum + row.amount_minor, 0);
  const money = (minor: number) => formatMoney(minor, currency, i18n.language);
  return (
    <View style={s.gap} testID={testID}>
      <Text weight="semibold">{title}</Text>
      <DonutChart title={title} data={data} format={money} centerLabel={money(total)} testID={testID ? `${testID}-chart` : undefined} />
    </View>
  );
}

/** Switch with a label and an optional explanation. */
export function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
  error,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  error?: string;
  testID?: string;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.toggle}>
        <View style={s.flex}>
          <Text variant="label">{label}</Text>
          {description ? <Text variant="small">{description}</Text> : null}
        </View>
        <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} trackColor={{ true: c.primary, false: c.border }} testID={testID} />
      </View>
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** Period chips of the dashboard and the reports (`custom` only where a range can be entered). */
export function PeriodChips({ value, onChange, periods }: { value: ReportPeriod; onChange: (period: ReportPeriod) => void; periods: ReportPeriod[] }) {
  const { t } = useTranslation();
  return (
    <ChoiceChips<ReportPeriod>
      label={t('finance.period.label')}
      value={value}
      onChange={onChange}
      options={periods.map((period) => ({ value: period, label: t(`finance.period.${period}`) }))}
      testID="period-chips"
    />
  );
}

/** True when a custom range is complete and in order (the request is not sent before that). */
export function periodReady(period: PeriodParams): boolean {
  if (period.period !== 'custom') return true;
  return Boolean(period.from && period.to && period.from <= period.to);
}

/** Entry to another finance screen: icon, title, one line of explanation. */
export function NavCard({ href, icon, tone, title, description, testID }: { href: Href; icon: LucideIcon; tone?: Tone; title: string; description: string; testID?: string }) {
  return (
    <Link href={href} asChild>
      <NavPressable accessibilityRole="link" accessibilityLabel={title} testID={testID}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <View style={s.flex}>
          <Text weight="semibold">{title}</Text>
          <Text variant="small">{description}</Text>
        </View>
        <ChevronRight size={18} color={c.muted} />
      </NavPressable>
    </Link>
  );
}

/** Builds its own pressed style: `Link asChild` drops style functions on the web. */
function NavPressable({ style: _linkStyle, ...props }: PressableProps) {
  return <Pressable {...props} style={({ pressed }) => [styles.nav, pressed && styles.navPressed]} />;
}

/** Files chosen on the device for an upload (bills, referral documents), with "remove". */
export function PickedFiles({
  label,
  hint,
  files,
  onChange,
  max,
  errors = {},
  testID = 'picked-files',
}: {
  label: string;
  hint?: string;
  files: PickedFile[];
  onChange: (files: PickedFile[]) => void;
  max: number;
  /** Server validation errors (`files.0`, …). */
  errors?: Record<string, string>;
  testID?: string;
}) {
  const { t, i18n } = useTranslation();
  const choose = async () => {
    const picked = await pickDocuments();
    if (!picked) return;
    const seen = new Set(files.map((file) => `${file.name}:${file.size}`));
    onChange([...files, ...picked.filter((file) => !seen.has(`${file.name}:${file.size}`))].slice(0, max));
  };
  return (
    <View style={s.gap} testID={testID}>
      <Text variant="label">{label}</Text>
      {files.map((file, index) => (
        <View key={`${file.name}:${file.size}`} style={styles.file}>
          <FileTile extension={extensionOf(file.name)} />
          <View style={s.flex}>
            <Text weight="medium" numberOfLines={1}>
              {file.name}
            </Text>
            <Text variant="caption" tone={errors[`files.${index}`] ? 'danger' : 'muted'}>
              {errors[`files.${index}`] ?? (file.size !== null ? formatBytes(file.size, i18n.language) : '')}
            </Text>
          </View>
          <IconAction icon={Trash2} label={t('documents.upload.remove', { name: file.name })} onPress={() => onChange(files.filter((_, i) => i !== index))} />
        </View>
      ))}
      {errors.files ? (
        <Text variant="small" tone="danger">
          {errors.files}
        </Text>
      ) : null}
      <Button
        title={t('finance.files.choose')}
        variant="secondary"
        size="sm"
        icon={FileUp}
        disabled={files.length >= max}
        onPress={() => void choose()}
        testID={`${testID}-choose`}
      />
      {hint ? <Text variant="small">{hint}</Text> : null}
    </View>
  );
}

/** Wraps the page-level actions of a detail screen. */
export function Actions({ children }: { children: ReactNode }) {
  return <View style={s.wrapRow}>{children}</View>;
}

const styles = themedStyles(() => StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 136,
    gap: tokens.space.xxs,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: tokens.space.sm },
  legend: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2 },
  swatch: { width: 12, height: 12, borderRadius: tokens.radius.sm / 2 },
  income: { backgroundColor: c.success },
  expense: { backgroundColor: c.warning },
  month: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  monthName: { width: 56 },
  bars: { flex: 1, gap: tokens.space.xxs },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2 },
  bar: { height: 10, borderRadius: tokens.radius.sm / 2 },
  field: { gap: tokens.space.xs + 2 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    padding: tokens.space.sm + 4,
    minHeight: tokens.layout.touchTarget + 12,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  navPressed: { backgroundColor: c.primarySoft, borderColor: c.primary },
  file: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
}));
