/** Dashboard widgets for client fees (Phase 13): advocate "fees" and client "payments". Figures are the server's. */
import { Link } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { formatDate } from '@/features/practice/format';
import { tokens } from '@/theme/tokens';

import { StatGrid } from './components';
import { formatMoney } from './format';
import { financeRoutes } from './routes';
import type { FeesWidgetData, MyFeeSummary } from './types';
import { themedStyles } from '@/theme/themedStyles';

/** Advocate: what clients owe and this month's money; a member without `finances.view` gets one honest line and no figures. */
export function AdvocateFees({ data }: { data: FeesWidgetData }) {
  const { t, i18n } = useTranslation();
  if (!data.can_view) {
    return (
      <Text variant="small" testID="fees-widget-no-access">
        {t('dashboard.widgets.fees.noAccess')}
      </Text>
    );
  }
  const money = (minor: number | undefined) => formatMoney(minor ?? 0, data.currency ?? 'INR', i18n.language);
  return (
    <View style={styles.gap} testID="fees-widget">
      <StatGrid
        items={[
          { key: 'outstanding', label: t('dashboard.widgets.fees.outstanding'), value: money(data.outstanding_minor), note: t('finance.stats.invoices', { count: data.unpaid_count ?? 0 }) },
          {
            key: 'overdue',
            label: t('dashboard.widgets.fees.overdue'),
            value: money(data.overdue_minor),
            tone: (data.overdue_minor ?? 0) > 0 ? 'danger' : 'default',
            note: t('finance.stats.invoices', { count: data.overdue_count ?? 0 }),
          },
          { key: 'received', label: t('dashboard.widgets.fees.received'), value: money(data.received_this_month_minor), tone: 'success' },
          { key: 'expenses', label: t('dashboard.widgets.fees.expenses'), value: money(data.expense_this_month_minor) },
        ]}
      />
      <Link href={financeRoutes.home} asChild>
        <Button title={t('dashboard.widgets.fees.open')} variant="ghost" size="sm" iconRight={ArrowRight} style={styles.alignStart} testID="open-finance" />
      </Link>
    </View>
  );
}

/** Client: what is due to the advocate. */
export function ClientPayments({ data }: { data: MyFeeSummary }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, data.currency, i18n.language);
  return (
    <View style={styles.gap} testID="payments-widget">
      <StatGrid
        items={[
          { key: 'balance', label: t('dashboard.widgets.payments.balance'), value: money(data.balance_minor), note: t('finance.stats.invoices', { count: data.owing_count }) },
          { key: 'overdue', label: t('dashboard.widgets.payments.overdue'), value: money(data.overdue_minor), tone: data.overdue_minor > 0 ? 'danger' : 'default' },
        ]}
      />
      <Text variant="small" testID="payments-next-due">
        {data.next_due_date ? t('myFees.summary.nextDue', { date: formatDate(data.next_due_date, i18n.language) }) : t('myFees.summary.nothingDue')}
      </Text>
      <Link href={financeRoutes.myFees} asChild>
        <Button title={t('dashboard.widgets.payments.open')} variant="ghost" size="sm" iconRight={ArrowRight} style={styles.alignStart} testID="open-my-fees" />
      </Link>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  gap: { gap: tokens.space.sm },
  alignStart: { alignSelf: 'flex-start' },
}));
