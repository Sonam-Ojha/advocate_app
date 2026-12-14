import { Stack } from 'expo-router';
import { HandCoins, ReceiptText } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState, Notice, SegmentedControl } from '@/components/ui';
import { OpenFileButton } from '@/features/documents/components';
import { LinkRow, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { usePage } from '@/features/practice/hooks';

import { FeeStatusBadge, StatGrid } from '../components';
import { formatMoney } from '../format';
import { useMyFees, useMyPayments } from '../queries';
import { financeRoutes } from '../routes';
import type { MyFeeSummary } from '../types';

type View_ = 'invoices' | 'payments';

/**
 * Client → Fees (read-only): what the advocate has billed, what was received
 * and what is still due. Payment is made to the advocate directly; nothing is
 * paid in the app.
 */
export function MyFeesScreen() {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<View_>('invoices');
  const [page, setPage] = usePage('invoices');
  const fees = useMyFees(page);

  return (
    <Screen testID="my-fees-screen" refreshing={fees.isRefetching} onRefresh={() => void fees.refetch()}>
      <Stack.Screen options={{ title: t('myFees.title') }} />
      <Text variant="small">{t('myFees.description')}</Text>
      <QueryState isPending={fees.isPending} isError={fees.isError && !fees.data} error={fees.error} retrying={fees.isFetching} onRetry={() => void fees.refetch()} />
      {fees.data ? (
        <>
          <Summary summary={fees.data.summary} />
          <Notice message={t('myFees.payDirectly')} testID="pay-directly" />
          <SegmentedControl<View_>
            label={t('myFees.view')}
            value={view}
            onChange={setView}
            options={[
              { value: 'invoices', label: t('myFees.invoices'), icon: ReceiptText },
              { value: 'payments', label: t('myFees.payments'), icon: HandCoins },
            ]}
            testID="my-fees-view"
          />
          {view === 'invoices' ? (
            <>
              {fees.data.items.length === 0 ? (
                <Card>
                  <EmptyState icon={ReceiptText} title={t('myFees.emptyTitle')} description={t('myFees.emptyDescription')} />
                </Card>
              ) : (
                <Card padding="none" style={s.listCard} testID="my-fees-list">
                  {fees.data.items.map((fee, index) => (
                    <LinkRow key={fee.uuid} href={financeRoutes.myFee(fee.uuid)} first={index === 0} label={`${fee.number}: ${fee.title}`} testID={`my-fee-${fee.uuid}`}>
                      <View style={s.between}>
                        <Text weight="semibold" style={s.flex} numberOfLines={2}>
                          {fee.title}
                        </Text>
                        <Text weight="semibold">{formatMoney(fee.total_minor, fee.currency, i18n.language)}</Text>
                      </View>
                      <Text variant="small" numberOfLines={1}>
                        {[fee.number, fee.advocate ?? fee.practice, fee.case?.title].filter(Boolean).join(' · ')}
                      </Text>
                      <View style={s.wrapRow}>
                        <FeeStatusBadge fee={{ status: 'issued', payment_status: fee.payment_status }} />
                        {fee.balance_minor > 0 ? (
                          <Text variant="caption" tone={fee.payment_status === 'overdue' ? 'danger' : 'muted'}>
                            {t('finance.fees.balanceLine', { amount: formatMoney(fee.balance_minor, fee.currency, i18n.language) })}
                            {fee.due_date ? ` · ${t('finance.fees.dueLine', { date: formatDate(fee.due_date, i18n.language) })}` : ''}
                          </Text>
                        ) : null}
                      </View>
                    </LinkRow>
                  ))}
                </Card>
              )}
              <Pager pagination={fees.data.pagination} onChange={setPage} />
            </>
          ) : (
            <MyPayments />
          )}
        </>
      ) : null}
    </Screen>
  );
}

function Summary({ summary }: { summary: MyFeeSummary }) {
  const { t, i18n } = useTranslation();
  const money = (minor: number) => formatMoney(minor, summary.currency, i18n.language);
  return (
    <Card testID="my-fees-summary">
      <StatGrid
        items={[
          { key: 'billed', label: t('myFees.summary.billed'), value: money(summary.billed_minor) },
          { key: 'paid', label: t('myFees.summary.paid'), value: money(summary.paid_minor), tone: 'success' },
          { key: 'balance', label: t('myFees.summary.balance'), value: money(summary.balance_minor), note: t('finance.stats.invoices', { count: summary.owing_count }) },
          { key: 'overdue', label: t('myFees.summary.overdue'), value: money(summary.overdue_minor), tone: summary.overdue_minor > 0 ? 'danger' : 'default' },
        ]}
      />
      <Text variant="small" testID="my-next-due">
        {summary.next_due_date ? t('myFees.summary.nextDue', { date: formatDate(summary.next_due_date, i18n.language) }) : t('myFees.summary.nothingDue')}
      </Text>
    </Card>
  );
}

function MyPayments() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = usePage('payments');
  const payments = useMyPayments(page);
  return (
    <>
      <QueryState isPending={payments.isPending} isError={payments.isError && !payments.data} error={payments.error} retrying={payments.isFetching} onRetry={() => void payments.refetch()} />
      {payments.data && payments.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={HandCoins} title={t('myFees.paymentsEmptyTitle')} description={t('myFees.paymentsEmptyDescription')} />
        </Card>
      ) : null}
      {payments.data && payments.data.items.length > 0 ? (
        <View style={s.gap} testID="my-payments-list">
          {payments.data.items.map((payment) => (
            <Card key={payment.uuid} testID={`my-payment-${payment.uuid}`}>
              <View style={s.between}>
                <Text weight="semibold" style={s.flex}>
                  {payment.receipt_number}
                </Text>
                <Text weight="semibold">{formatMoney(payment.amount_minor, payment.currency, i18n.language)}</Text>
              </View>
              <Text variant="small">
                {[formatDate(payment.paid_on, i18n.language), t(`finance.method.${payment.method}`), payment.case?.title].filter(Boolean).join(' · ')}
              </Text>
              {payment.invoices.length > 0 ? <Text variant="caption">{t('myFees.forInvoices', { numbers: payment.invoices.join(', ') })}</Text> : null}
              {payment.advance_minor > 0 ? (
                <Text variant="caption">{t('myFees.advanceHeld', { amount: formatMoney(payment.advance_minor, payment.currency, i18n.language) })}</Text>
              ) : null}
              <OpenFileButton
                path={`/my/payments/${payment.uuid}/receipt`}
                fileName={`receipt-${payment.receipt_number}.pdf`}
                label={t('myFees.downloadReceiptNumber', { number: payment.receipt_number })}
                variant="secondary"
                download
                testID={`my-receipt-${payment.uuid}`}
              />
            </Card>
          ))}
        </View>
      ) : null}
      {payments.data ? <Pager pagination={payments.data.pagination} onChange={setPage} /> : null}
    </>
  );
}
