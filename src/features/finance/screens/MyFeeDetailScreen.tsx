import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Notice } from '@/components/ui';
import { OpenFileButton } from '@/features/documents/components';
import { DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';

import { hundredthsInput, toHundredths } from '../calc';
import { AmountRow, FeeStatusBadge } from '../components';
import { formatMoney } from '../format';
import { useMyFee } from '../queries';

/** Client → Fees → one invoice (read-only): lines, totals, payments received, and the PDFs. */
export function MyFeeDetailScreen() {
  const { t, i18n } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const query = useMyFee(uuid);
  const fee = query.data;
  const money = (minor: number) => (fee ? formatMoney(minor, fee.currency, i18n.language) : '');

  return (
    <Screen testID="my-fee-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: fee?.number ?? t('myFees.invoiceTitle') }} />
      <QueryState isPending={query.isPending} isError={query.isError && !fee} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {fee ? (
        <>
          <Section title={fee.title} description={t(`finance.feeType.${fee.fee_type}`)} testID="my-fee-summary">
            <View style={s.wrapRow}>
              <FeeStatusBadge fee={{ status: 'issued', payment_status: fee.payment_status }} />
              <Text variant="small">{fee.number}</Text>
            </View>
            <DetailRows
              items={[
                { label: t('myFees.advocate'), value: [fee.advocate, fee.practice].filter(Boolean).join(' · ') },
                { label: t('finance.fields.case'), value: fee.case?.title },
                { label: t('finance.fields.issueDate'), value: formatDate(fee.issue_date, i18n.language) },
                { label: t('finance.fields.dueDate'), value: formatDate(fee.due_date, i18n.language) },
              ]}
            />
            <OpenFileButton path={`/my/fees/${fee.uuid}/pdf`} fileName={`invoice-${fee.number}.pdf`} label={t('myFees.downloadInvoice')} download testID="my-invoice-pdf" />
          </Section>

          <Section title={t('finance.fee.items')} testID="my-fee-items">
            {fee.items.map((item, index) => (
              <View key={`${index}-${item.description}`} style={s.gap}>
                <View style={s.between}>
                  <Text weight="medium" style={s.flex}>
                    {item.description}
                  </Text>
                  <Text weight="medium">{money(item.amount_minor)}</Text>
                </View>
                <Text variant="caption">{t('finance.fee.lineDetail', { quantity: hundredthsInput(toHundredths(item.quantity)), rate: money(item.rate_minor) })}</Text>
              </View>
            ))}
            <View style={s.gap} testID="my-fee-totals">
              <AmountRow label={t('finance.totals.subtotal')} value={money(fee.subtotal_minor)} />
              {fee.discount_minor > 0 ? <AmountRow label={t('finance.totals.discount')} value={`− ${money(fee.discount_minor)}`} /> : null}
              {fee.tax_minor > 0 ? <AmountRow label={t('finance.totals.taxPercent', { percent: hundredthsInput(toHundredths(fee.tax_percent)) })} value={money(fee.tax_minor)} /> : null}
              <AmountRow label={t('finance.totals.total')} value={money(fee.total_minor)} strong testID="my-fee-total" />
              <AmountRow label={t('finance.totals.paid')} value={money(fee.paid_minor)} />
              <AmountRow label={t('finance.totals.balance')} value={money(fee.balance_minor)} strong tone={fee.payment_status === 'overdue' ? 'danger' : 'default'} testID="my-fee-balance" />
            </View>
            {fee.notes ? <Text variant="small">{fee.notes}</Text> : null}
          </Section>

          <Section title={t('myFees.payments')} testID="my-fee-payments">
            {fee.payments.length === 0 ? <Text variant="small">{t('myFees.noPaymentsYet')}</Text> : null}
            {fee.payments.map((payment) => (
              <View key={payment.uuid} style={s.gap} testID={`my-fee-payment-${payment.uuid}`}>
                <View style={s.between}>
                  <Text weight="medium" style={s.flex}>
                    {payment.receipt_number}
                  </Text>
                  <Text weight="semibold">{money(payment.amount_minor)}</Text>
                </View>
                <Text variant="caption">
                  {formatDate(payment.paid_on, i18n.language)} · {t(`finance.method.${payment.method}`)}
                </Text>
                <OpenFileButton
                  path={`/my/payments/${payment.uuid}/receipt`}
                  fileName={`receipt-${payment.receipt_number}.pdf`}
                  label={t('myFees.downloadReceipt')}
                  variant="secondary"
                  download
                  testID={`my-fee-receipt-${payment.uuid}`}
                />
              </View>
            ))}
          </Section>

          {fee.balance_minor > 0 ? <Notice message={t('myFees.payDirectly')} testID="pay-directly" /> : null}
        </>
      ) : null}
    </Screen>
  );
}
