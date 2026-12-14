import { Link, Stack } from 'expo-router';
import { BarChart3, FilePlus2, HandCoins, Receipt, ReceiptText, Settings2, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { WidgetColumns } from '@/features/dashboard/widgets';
import { LinkRow, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { useDeviceLayout } from '@/navigation/deviceLayout';

import { AmountRow, CategoryDonut, FinanceState, financeReady, MonthlyChart, NavCard, PeriodChips, StatGrid, useCanManageFinance } from '../components';
import { categoryLabel, formatMoney } from '../format';
import { useFinanceDashboard } from '../queries';
import { financeRoutes } from '../routes';
import type { FinanceDashboard, ReportPeriod } from '../types';

const PERIODS: ReportPeriod[] = ['month', 'quarter', 'year', 'last_12_months'];

/**
 * Settings → Fees and finance: what came in, what went out and what clients
 * still owe, with the way to fees, payments, income and expenses, reports and
 * settings. Every figure is the server's (cash basis; docs/NETWORK_AND_FINANCE.md §7).
 */
export function FinanceHomeScreen() {
  const { t, i18n } = useTranslation();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const query = useFinanceDashboard({ period });
  const data = query.data;
  const canManage = useCanManageFinance(data?.can_manage);
  const wide = useDeviceLayout().columns > 1;
  const state = <FinanceState query={query} />;

  return (
    <Screen testID="finance-home" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.title') }} />
      <Text variant="small">{t('finance.description')}</Text>
      {state}
      {data && financeReady(query) ? (
        <>
          <PeriodChips value={period} onChange={setPeriod} periods={PERIODS} />
          <Text variant="caption" testID="finance-range">
            {t('finance.period.range', { from: formatDate(data.period.from, i18n.language), to: formatDate(data.period.to, i18n.language) })}
          </Text>
          <Figures data={data} />
          {canManage ? (
            <View style={s.wrapRow}>
              <Link href={financeRoutes.newFee()} asChild>
                <Button title={t('finance.fees.add')} size="sm" icon={FilePlus2} testID="new-fee" />
              </Link>
              <Link href={financeRoutes.newPayment()} asChild>
                <Button title={t('finance.payments.recordAdvance')} variant="secondary" size="sm" icon={HandCoins} testID="record-advance" />
              </Link>
              <Link href={financeRoutes.newEntry('expense')} asChild>
                <Button title={t('finance.entries.addExpense')} variant="secondary" size="sm" icon={Wallet} testID="add-expense" />
              </Link>
            </View>
          ) : null}
          <WidgetColumns
            wide={wide}
            single={[
              <Chart key="chart" data={data} />,
              <Categories key="categories" data={data} />,
              <Cases key="cases" data={data} />,
              <Recent key="recent" data={data} />,
              <Entries key="nav" />,
            ]}
            left={[<Chart key="chart" data={data} />, <Categories key="categories" data={data} />, <Entries key="nav" />]}
            right={[<Cases key="cases" data={data} />, <Recent key="recent" data={data} />]}
          />
        </>
      ) : null}
    </Screen>
  );
}

function Figures({ data }: { data: FinanceDashboard }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, data.summary.currency, i18n.language);
  const { summary, outstanding } = data;
  return (
    <StatGrid
      testID="finance-stats"
      items={[
        { key: 'income', label: t('finance.stats.income'), value: money(summary.income_minor), tone: 'success' },
        { key: 'expense', label: t('finance.stats.expense'), value: money(summary.expense_minor), tone: 'warning' },
        { key: 'net', label: t('finance.stats.net'), value: money(summary.net_minor), tone: summary.net_minor < 0 ? 'danger' : 'default' },
        {
          key: 'pending',
          label: t('finance.stats.pending'),
          value: money(outstanding.outstanding_minor),
          note: t('finance.stats.invoices', { count: outstanding.unpaid_count }),
        },
        {
          key: 'overdue',
          label: t('finance.stats.overdue'),
          value: money(outstanding.overdue_minor),
          tone: outstanding.overdue_minor > 0 ? 'danger' : 'default',
          note: t('finance.stats.invoices', { count: outstanding.overdue_count }),
        },
        { key: 'advance', label: t('finance.stats.advance'), value: money(outstanding.advance_minor) },
      ]}
    />
  );
}

function Chart({ data }: { data: FinanceDashboard }) {
  const { t } = useTranslation();
  return (
    <Section title={t('finance.chart.title')} description={t('finance.chart.description')} testID="finance-chart">
      <MonthlyChart months={data.monthly} currency={data.summary.currency} />
    </Section>
  );
}

/** Where the period's money came from and went, by category (nothing when there were no amounts). */
function Categories({ data }: { data: FinanceDashboard }) {
  const { t } = useTranslation();
  const { summary } = data;
  const any = [...summary.income_by_category, ...summary.expense_by_category].some((row) => row.amount_minor > 0);
  if (!any) return null;
  return (
    <Section title={t('finance.chart.categoriesTitle')} description={t('finance.chart.categoriesDescription')} testID="finance-categories">
      <CategoryDonut title={t('finance.chart.incomeByCategory')} rows={summary.income_by_category} currency={summary.currency} testID="income-donut" />
      <CategoryDonut title={t('finance.chart.expenseByCategory')} rows={summary.expense_by_category} currency={summary.currency} testID="expense-donut" />
    </Section>
  );
}

function Cases({ data }: { data: FinanceDashboard }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, data.summary.currency, i18n.language);
  return (
    <Section title={t('finance.cases.title')} description={t('finance.cases.description')} testID="finance-cases">
      {data.cases.length === 0 ? <Text variant="small">{t('finance.cases.empty')}</Text> : null}
      {data.cases.map((row) => (
        <View key={row.case.uuid} style={s.gap} testID={`finance-case-${row.case.uuid}`}>
          <Text weight="semibold">{row.case.title}</Text>
          {row.case.case_number ? <Text variant="caption">{row.case.case_number}</Text> : null}
          <AmountRow label={t('finance.cases.billed')} value={money(row.billed_minor)} />
          <AmountRow label={t('finance.cases.received')} value={money(row.received_minor + row.other_income_minor)} />
          <AmountRow label={t('finance.cases.expense')} value={money(row.expense_minor)} />
          <AmountRow label={t('finance.cases.net')} value={money(row.net_minor)} tone={row.net_minor < 0 ? 'danger' : 'default'} />
          <AmountRow label={t('finance.cases.pending')} value={money(row.pending_minor)} tone={row.pending_minor > 0 ? 'warning' : 'default'} />
        </View>
      ))}
    </Section>
  );
}

function Recent({ data }: { data: FinanceDashboard }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, data.summary.currency, i18n.language);
  return (
    <Section title={t('finance.recent.title')} testID="finance-recent">
      {data.recent.length === 0 ? <Text variant="small">{t('finance.recent.empty')}</Text> : null}
      <View>
        {data.recent.map((row, index) => (
          <LinkRow
            key={`${row.kind}-${row.uuid}`}
            href={row.kind === 'payment' ? financeRoutes.payment(row.uuid) : financeRoutes.entry(row.uuid)}
            first={index === 0}
            label={row.label}
            testID={`recent-${row.uuid}`}
          >
            <View style={s.between}>
              <Text weight="medium" style={s.flex} numberOfLines={2}>
                {row.label}
              </Text>
              <Text weight="semibold" tone={row.direction === 'income' ? 'success' : 'warning'}>
                {row.direction === 'income' ? '+' : '−'} {money(row.amount_minor)}
              </Text>
            </View>
            <Text variant="caption">
              {[formatDate(row.date, i18n.language), categoryLabel(row.category, row.custom_category, t), row.party, row.case].filter(Boolean).join(' · ')}
            </Text>
          </LinkRow>
        ))}
      </View>
    </Section>
  );
}

function Entries() {
  const { t } = useTranslation();
  return (
    <Section title={t('finance.nav.title')} testID="finance-nav">
      <View style={s.gap}>
        <NavCard href={financeRoutes.fees} icon={ReceiptText} title={t('finance.nav.fees')} description={t('finance.nav.feesHint')} testID="open-fees" />
        <NavCard href={financeRoutes.payments} icon={HandCoins} tone="success" title={t('finance.nav.payments')} description={t('finance.nav.paymentsHint')} testID="open-payments" />
        <NavCard href={financeRoutes.entries} icon={Wallet} tone="warning" title={t('finance.nav.entries')} description={t('finance.nav.entriesHint')} testID="open-entries" />
        <NavCard href={financeRoutes.reports} icon={BarChart3} tone="accent" title={t('finance.nav.reports')} description={t('finance.nav.reportsHint')} testID="open-reports" />
        <NavCard href={financeRoutes.outstanding} icon={Receipt} tone="danger" title={t('finance.nav.outstanding')} description={t('finance.nav.outstandingHint')} testID="open-outstanding" />
        <NavCard href={financeRoutes.settings} icon={Settings2} tone="neutral" title={t('finance.nav.settings')} description={t('finance.nav.settingsHint')} testID="open-finance-settings" />
      </View>
    </Section>
  );
}
