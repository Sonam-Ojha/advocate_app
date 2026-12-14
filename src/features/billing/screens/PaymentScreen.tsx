import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';

import { PaymentStatusBadge, RefundStatusBadge } from '../components';
import { failureText, formatMoney } from '../format';
import { useInvoice, useOpenCreditNote, useOpenInvoice, usePayment } from '../queries';
import { billingRoutes } from '../routes';
import { InvoiceKind } from './HistoryScreen';

/**
 * One payment: what was paid, the breakdown (price, discounts, coupon, credit, tax, total, refunds) and its result,
 * with its invoice and credit notes. Read only: the app never starts, retries or simulates a payment (D9).
 */
export function PaymentScreen() {
  const { t, i18n } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const query = usePayment(uuid);
  const payment = query.data?.payment;
  const invoice = useInvoice(payment?.invoice?.uuid);
  const openInvoice = useOpenInvoice();
  const openCreditNote = useOpenCreditNote();
  const money = (minor: number) => (payment ? formatMoney(minor, payment.currency, i18n.language) : '');
  // On a phone the actions fill the width (easier to reach, equal widths); on a tablet they keep their own.
  const block = useDeviceLayout().columns === 1;
  const creditNotes = invoice.data?.credit_notes ?? [];

  return (
    <Screen testID="payment-screen" subscriptionBanner={false} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('billing.payment.title') }} />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {payment ? (
        <>
          <Section title={t('billing.payment.summary')} testID="payment-summary">
            <View style={s.gap}>
              <PaymentStatusBadge payment={payment} />
              <DetailRows
                items={[
                  { label: t('billing.payments.plan'), value: payment.plan?.name },
                  { label: t('billing.payment.cycle'), value: payment.plan?.billing_cycle ? t(`billing.cycles.${payment.plan.billing_cycle}`) : null },
                  { label: t('billing.payment.purpose'), value: t(`billing.purpose.${payment.purpose}`, { defaultValue: payment.purpose }) },
                  { label: t('billing.payment.price'), value: money(payment.base_minor) },
                  { label: t('billing.payment.discount'), value: payment.discount_minor > 0 ? `− ${money(payment.discount_minor)}` : null },
                  {
                    label: payment.coupon ? t('billing.payment.coupon', { code: payment.coupon.code }) : t('billing.payment.couponPlain'),
                    value: payment.coupon && payment.coupon.discount_minor > 0 ? `− ${money(payment.coupon.discount_minor)}` : null,
                  },
                  { label: t('billing.payment.credit'), value: (payment.credit_minor ?? 0) > 0 ? `− ${money(payment.credit_minor ?? 0)}` : null },
                  { label: t('billing.payment.tax'), value: payment.tax_minor > 0 ? money(payment.tax_minor) : null },
                  { label: t('billing.payment.started'), value: formatDateTime(payment.created_at, i18n.language) },
                ]}
              />
              <View style={s.between}>
                <Text weight="semibold">{t('billing.payment.total')}</Text>
                <Text variant="heading" testID="payment-total">
                  {money(payment.amount_minor)}
                </Text>
              </View>
              {(payment.refunded_minor ?? 0) > 0 ? (
                <Text variant="small" testID="payment-refunded">
                  {t('billing.payment.refundedAmount', { amount: money(payment.refunded_minor ?? 0) })}
                </Text>
              ) : null}
            </View>
          </Section>

          {payment.status === 'paid' || payment.status === 'refunded' || payment.status === 'partially_refunded' ? (
            <View style={s.gap} testID="payment-paid">
              {payment.status === 'paid' ? (
                <Notice tone="success" title={t('billing.payment.paidTitle')} message={t('billing.payment.paid', { time: formatDateTime(payment.paid_at, i18n.language) })} />
              ) : (
                <Notice
                  title={t(`billing.payment.${payment.status === 'refunded' ? 'refundedTitle' : 'partialTitle'}`)}
                  message={t('billing.payment.refundedBody')}
                  testID="payment-refund-notice"
                />
              )}
              {openInvoice.isError || openCreditNote.isError ? <Notice tone="danger" message={t('billing.history.openFailed')} /> : null}
              {invoice.data ? <InvoiceKind invoice={invoice.data} /> : null}
              {payment.invoice ? (
                <Button
                  title={t('billing.history.invoiceFor', { number: payment.invoice.number })}
                  variant="secondary"
                  icon={FileText}
                  loading={openInvoice.isPending}
                  onPress={() => payment.invoice && openInvoice.mutate(payment.invoice)}
                  block={block}
                  testID="open-payment-invoice"
                />
              ) : null}
              {creditNotes.map((note) => (
                <View key={note.uuid} style={s.gap} testID={`credit-note-${note.uuid}`}>
                  <View style={s.wrapRow}>
                    <RefundStatusBadge status={note.status} />
                    <Text variant="small">{money(note.amount_minor)}</Text>
                  </View>
                  <Button
                    title={t('billing.refunds.creditNote', { number: note.number ?? '' })}
                    variant="secondary"
                    size="sm"
                    icon={FileText}
                    loading={openCreditNote.isPending && openCreditNote.variables?.uuid === note.uuid}
                    onPress={() => openCreditNote.mutate({ uuid: note.uuid, number: note.number })}
                    testID={`open-credit-note-${note.uuid}`}
                  />
                </View>
              ))}
              <Link href={billingRoutes.home} asChild>
                <Button title={t('billing.payment.toSubscription')} block={block} testID="back-to-subscription" />
              </Link>
            </View>
          ) : null}

          {payment.status === 'failed' ? (
            <View testID="payment-failed">
              <Notice
                tone="danger"
                title={t('billing.payment.failedTitle')}
                message={`${failureText(payment.failure_code, t, (key) => i18n.exists(key))} ${t('billing.payment.failedAccess')}`}
              />
            </View>
          ) : null}

          {payment.status === 'cancelled' ? (
            <Notice title={t('billing.payment.cancelledTitle')} message={t('billing.payment.cancelledBody')} testID="payment-cancelled" />
          ) : null}

          {payment.status === 'created' || payment.status === 'pending' ? (
            <Notice tone="warning" title={t('billing.payment.openTitle')} message={t('billing.payment.openBody')} testID="payment-open" />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
