import { Stack } from 'expo-router';
import { Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState } from '@/components/ui';
import { Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { CheckRow } from '@/features/practice/pickers';

import { AmountRow, FinanceState, StatGrid, financeReady } from '../components';
import { formatMoney } from '../format';
import { useFinanceSettings, useOutstanding } from '../queries';

/** Settings → Fees and finance → Outstanding: what each client owes today. */
export function OutstandingScreen() {
  const { t, i18n } = useTranslation();
  const [owing, setOwing] = useState(true);
  const query = useOutstanding(owing);
  const data = query.data;
  // The report carries no currency of its own: it is the practice's one currency, read from the finance settings.
  const currency = useFinanceSettings().data?.currency ?? 'INR';
  const money = (minor: number) => formatMoney(minor, currency, i18n.language);

  return (
    <Screen testID="outstanding-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.outstanding.title') }} />
      <Text variant="small">{t('finance.outstanding.description')}</Text>
      <FinanceState query={query} />
      {data && financeReady(query) ? (
        <>
          <Text variant="caption">{t('finance.outstanding.asOf', { date: formatDate(data.today, i18n.language) })}</Text>
          <StatGrid
            testID="outstanding-totals"
            items={[
              { key: 'pending', label: t('finance.stats.pending'), value: money(data.totals.outstanding_minor), note: t('finance.stats.invoices', { count: data.totals.unpaid_count }) },
              {
                key: 'overdue',
                label: t('finance.stats.overdue'),
                value: money(data.totals.overdue_minor),
                tone: data.totals.overdue_minor > 0 ? 'danger' : 'default',
                note: t('finance.stats.invoices', { count: data.totals.overdue_count }),
              },
              { key: 'advance', label: t('finance.stats.advance'), value: money(data.totals.advance_minor) },
            ]}
          />
          <Card>
            <CheckRow label={t('finance.outstanding.onlyOwing')} checked={owing} onChange={setOwing} testID="only-owing" />
          </Card>
          {data.clients.length === 0 ? (
            <Card>
              <EmptyState icon={Users} title={t('finance.outstanding.emptyTitle')} description={owing ? t('finance.outstanding.emptyOwing') : t('finance.outstanding.emptyAll')} />
            </Card>
          ) : (
            data.clients.map((row) => (
              <Section key={row.client.uuid} title={row.client.name} description={t('finance.stats.invoices', { count: row.fees_count })} testID={`outstanding-${row.client.uuid}`}>
                <View style={s.gap}>
                  <AmountRow label={t('finance.outstanding.billed')} value={money(row.billed_minor)} />
                  <AmountRow label={t('finance.outstanding.paid')} value={money(row.paid_minor)} />
                  <AmountRow label={t('finance.totals.balance')} value={money(row.balance_minor)} strong />
                  <AmountRow label={t('finance.stats.overdue')} value={money(row.overdue_minor)} tone={row.overdue_minor > 0 ? 'danger' : 'default'} />
                  <AmountRow label={t('finance.stats.advance')} value={money(row.advance_minor)} />
                </View>
                {row.oldest_due_date ? <Text variant="caption">{t('finance.outstanding.oldestDue', { date: formatDate(row.oldest_due_date, i18n.language) })}</Text> : null}
              </Section>
            ))
          )}
        </>
      ) : null}
    </Screen>
  );
}
