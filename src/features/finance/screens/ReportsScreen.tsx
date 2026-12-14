import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, DateField, Notice } from '@/components/ui';
import { OpenFileButton } from '@/features/documents/components';
import { Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';

import { AmountRow, CategoryDonut, FinanceState, MonthlyChart, PeriodChips, StatGrid, financeReady, periodReady } from '../components';
import { categoryLabel, formatMoney, monthName } from '../format';
import { exportPath, useFinanceReport } from '../queries';
import { REPORT_PERIODS, type CategoryAmount, type FinanceReport, type PeriodParams, type ReportPeriod } from '../types';

/**
 * Settings → Fees and finance → Reports: income, expenses and what is owed for
 * a period (the financial year runs 1 April – 31 March), by category, month and
 * case, with the PDF and Excel exports.
 */
export function ReportsScreen() {
  const { t, i18n } = useTranslation();
  const [period, setPeriod] = useState<ReportPeriod>('year');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params: PeriodParams = period === 'custom' ? { period, from, to } : { period };
  const ready = periodReady(params);
  const query = useFinanceReport(params, ready);
  const data = query.data;

  return (
    <Screen testID="reports-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.reports.title') }} />
      <Text variant="small">{t('finance.reports.description')}</Text>

      <Card>
        <PeriodChips value={period} onChange={setPeriod} periods={REPORT_PERIODS} />
        {period === 'custom' ? (
          <>
            <DateField label={t('finance.filters.from')} value={from} onChange={setFrom} testID="report-from" />
            <DateField label={t('finance.filters.to')} value={to} onChange={setTo} testID="report-to" />
            {!ready ? <Text variant="small">{from && to ? t('finance.reports.rangeOrder') : t('finance.reports.chooseRange')}</Text> : null}
          </>
        ) : null}
      </Card>

      {ready ? <FinanceState query={query} /> : null}

      {ready && data && financeReady(query) ? (
        <>
          {query.isError ? <Notice tone="danger" message={query.error instanceof Error && query.error.message ? query.error.message : t('practice.loadError')} /> : null}
          <Text variant="caption" testID="report-range">
            {t('finance.period.range', { from: formatDate(data.period.from, i18n.language), to: formatDate(data.period.to, i18n.language) })}
          </Text>
          <Section title={t('finance.reports.export')} description={t('finance.reports.exportHint')} testID="report-export">
            <View style={s.wrapRow}>
              <OpenFileButton
                path={exportPath('pdf', params)}
                fileName={`finance-report-${data.period.from}-to-${data.period.to}.pdf`}
                label={t('finance.reports.exportPdf')}
                download
                testID="export-pdf"
              />
              <OpenFileButton
                path={exportPath('xlsx', params)}
                fileName={`finance-report-${data.period.from}-to-${data.period.to}.xlsx`}
                label={t('finance.reports.exportExcel')}
                variant="secondary"
                download
                testID="export-xlsx"
              />
            </View>
          </Section>
          <Report data={data} />
        </>
      ) : null}
    </Screen>
  );
}

function Report({ data }: { data: FinanceReport }) {
  const { t, i18n } = useTranslation();
  const { summary, outstanding } = data;
  const money = (minor: number) => formatMoney(minor, summary.currency, i18n.language);

  return (
    <>
      <Section title={t('finance.reports.summary')} testID="report-summary">
        <StatGrid
          items={[
            { key: 'income', label: t('finance.stats.income'), value: money(summary.income_minor), tone: 'success' },
            { key: 'expense', label: t('finance.stats.expense'), value: money(summary.expense_minor), tone: 'warning' },
            { key: 'net', label: t('finance.stats.net'), value: money(summary.net_minor), tone: summary.net_minor < 0 ? 'danger' : 'default' },
            { key: 'pending', label: t('finance.stats.pending'), value: money(outstanding.outstanding_minor) },
          ]}
        />
        <View style={s.gap}>
          <AmountRow label={t('finance.reports.feeIncome', { count: summary.payments_count })} value={money(summary.fee_income_minor)} />
          <AmountRow label={t('finance.reports.advanceReceived')} value={money(summary.advance_received_minor)} />
          <AmountRow label={t('finance.reports.otherIncome')} value={money(summary.other_income_minor)} />
          <AmountRow label={t('finance.stats.overdue')} value={money(outstanding.overdue_minor)} tone={outstanding.overdue_minor > 0 ? 'danger' : 'default'} />
          <AmountRow label={t('finance.stats.advance')} value={money(outstanding.advance_minor)} />
        </View>
        <Text variant="small">{t('finance.reports.basis')}</Text>
      </Section>

      <CategoryTable title={t('finance.reports.incomeByCategory')} rows={summary.income_by_category} currency={summary.currency} money={money} testID="income-by-category" />
      <CategoryTable title={t('finance.reports.expenseByCategory')} rows={summary.expense_by_category} currency={summary.currency} money={money} testID="expense-by-category" />

      <Section title={t('finance.reports.monthly')} testID="report-monthly">
        <MonthlyChart months={data.monthly} currency={summary.currency} testID="report-chart" />
        {data.monthly.map((month) => (
          <View key={month.month} style={s.gap} testID={`report-month-${month.month}`}>
            <Text weight="semibold">{monthName(month.month, i18n.language)}</Text>
            <AmountRow label={t('finance.stats.income')} value={money(month.income_minor)} />
            <AmountRow label={t('finance.stats.expense')} value={money(month.expense_minor)} />
            <AmountRow label={t('finance.stats.net')} value={money(month.net_minor)} tone={month.net_minor < 0 ? 'danger' : 'default'} />
          </View>
        ))}
      </Section>

      <Section title={t('finance.cases.title')} testID="report-cases">
        {data.cases.length === 0 ? <Text variant="small">{t('finance.cases.empty')}</Text> : null}
        {data.cases.map((row) => (
          <View key={row.case.uuid} style={s.gap}>
            <Text weight="semibold">{row.case.title}</Text>
            {row.case.case_number ? <Text variant="caption">{row.case.case_number}</Text> : null}
            <AmountRow label={t('finance.cases.billed')} value={money(row.billed_minor)} />
            <AmountRow label={t('finance.cases.received')} value={money(row.received_minor + row.other_income_minor)} />
            <AmountRow label={t('finance.cases.expense')} value={money(row.expense_minor)} />
            <AmountRow label={t('finance.cases.net')} value={money(row.net_minor)} tone={row.net_minor < 0 ? 'danger' : 'default'} />
            <AmountRow label={t('finance.cases.pending')} value={money(row.pending_minor)} />
          </View>
        ))}
      </Section>
    </>
  );
}

function CategoryTable({
  title,
  rows,
  currency,
  money,
  testID,
}: {
  title: string;
  rows: CategoryAmount[];
  currency: string;
  money: (minor: number) => string;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <Section title={title} testID={testID}>
      {rows.length === 0 ? <Text variant="small">{t('finance.reports.noCategoryRows')}</Text> : null}
      <CategoryDonut title={title} rows={rows} currency={currency} testID={`${testID}-donut`} />
      <View style={s.gap}>
        {rows.map((row, index) => (
          <AmountRow key={`${row.category}-${row.custom_category ?? ''}-${index}`} label={categoryLabel(row.category, row.custom_category, t)} value={money(row.amount_minor)} />
        ))}
      </View>
    </Section>
  );
}
