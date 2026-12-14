import { Stack, useLocalSearchParams } from 'expo-router';
import { FileText, ReceiptText, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, SegmentedControl } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { LinkRow, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { usePage } from '@/features/practice/hooks';

import { PaymentStatusBadge, RefundStatusBadge } from '../components';
import { failureText, formatDay, formatMoney } from '../format';
import { useInvoices, useOpenCreditNote, useOpenInvoice, usePayments, useRefunds } from '../queries';
import { billingRoutes, type HistoryView } from '../routes';
import type { BillingInvoice } from '../types';

const VIEWS: HistoryView[] = ['payments', 'invoices', 'refunds'];

/** Settings → Subscription → Payments, invoices and refunds (`?view=invoices|refunds` opens a list). */
export function HistoryScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<HistoryView>(VIEWS.includes(params.view as HistoryView) ? (params.view as HistoryView) : 'payments');

  return (
    <Screen testID="billing-history-screen" subscriptionBanner={false}>
      <Stack.Screen options={{ title: t('billing.history.title') }} />
      <SegmentedControl
        label={t('billing.history.view')}
        value={view}
        onChange={setView}
        options={[
          { value: 'payments', label: t('billing.tabs.payments'), icon: ReceiptText },
          { value: 'invoices', label: t('billing.tabs.invoices'), icon: FileText },
          { value: 'refunds', label: t('billing.tabs.refunds'), icon: Undo2 },
        ]}
        testID="history-view"
      />
      {view === 'payments' ? <Payments /> : view === 'invoices' ? <Invoices /> : <Refunds />}
    </Screen>
  );
}

function Payments() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = usePage('payments');
  const payments = usePayments(page);
  return (
    <>
      <QueryState isPending={payments.isPending} isError={payments.isError} error={payments.error} retrying={payments.isFetching} onRetry={() => void payments.refetch()} />
      {payments.data && payments.data.items.length === 0 ? (
        <EmptyState icon={ReceiptText} title={t('billing.payments.emptyTitle')} description={t('billing.payments.emptyDescription')} />
      ) : null}
      {payments.data && payments.data.items.length > 0 ? (
        <Card padding="none" style={s.listCard} testID="payment-list">
          {payments.data.items.map((payment, index) => (
            <LinkRow
              key={payment.uuid}
              href={billingRoutes.payment(payment.uuid)}
              first={index === 0}
              label={`${t('billing.history.openPayment')}: ${payment.plan?.name ?? t('billing.overview.noPlan')}`}
              testID={`payment-row-${payment.uuid}`}
            >
              <View style={s.between}>
                <Text weight="semibold" style={s.flex}>
                  {payment.plan?.name ?? t('billing.overview.noPlan')}
                </Text>
                <Text weight="semibold">{formatMoney(payment.amount_minor, payment.currency, i18n.language)}</Text>
              </View>
              <View style={s.wrapRow}>
                <PaymentStatusBadge payment={payment} />
                <Text variant="caption">
                  {t(`billing.purpose.${payment.purpose}`, { defaultValue: payment.purpose })} ·{' '}
                  {formatDateTime(payment.paid_at ?? payment.failed_at ?? payment.cancelled_at ?? payment.created_at, i18n.language)}
                </Text>
              </View>
              {payment.status === 'failed' ? <Text variant="small">{failureText(payment.failure_code, t, (key) => i18n.exists(key))}</Text> : null}
              {(payment.refunded_minor ?? 0) > 0 ? (
                <Text variant="small">{t('billing.payment.refundedAmount', { amount: formatMoney(payment.refunded_minor ?? 0, payment.currency, i18n.language) })}</Text>
              ) : null}
              {payment.invoice ? <Text variant="caption">{t('billing.history.invoiceFor', { number: payment.invoice.number })}</Text> : null}
            </LinkRow>
          ))}
        </Card>
      ) : null}
      {payments.data ? <Pager pagination={payments.data.pagination} onChange={setPage} /> : null}
    </>
  );
}

/** "Invoice / payment receipt — not a GST tax invoice" until the server marks an invoice as a tax invoice. */
export function InvoiceKind({ invoice }: { invoice: Pick<BillingInvoice, 'is_tax_invoice' | 'title' | 'uuid'> }) {
  const { t } = useTranslation();
  const tax = invoice.is_tax_invoice === true || invoice.title === 'tax_invoice';
  if (invoice.is_tax_invoice === undefined && invoice.title === undefined) return null;
  return (
    <View style={s.gap} testID={`invoice-kind-${invoice.uuid}`}>
      <Badge tone={tax ? 'primary' : 'neutral'} label={tax ? t('billing.invoices.taxInvoice') : t('billing.invoices.receipt')} />
      {tax ? null : <Text variant="caption">{t('billing.invoices.notTaxInvoice')}</Text>}
    </View>
  );
}

function Invoices() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = usePage('invoices');
  const invoices = useInvoices(page);
  const open = useOpenInvoice();
  return (
    <>
      <QueryState isPending={invoices.isPending} isError={invoices.isError} error={invoices.error} retrying={invoices.isFetching} onRetry={() => void invoices.refetch()} />
      {open.isError ? <Notice tone="danger" message={t('billing.history.openFailed')} /> : null}
      {invoices.data && invoices.data.items.length === 0 ? (
        <EmptyState icon={FileText} title={t('billing.invoices.emptyTitle')} description={t('billing.invoices.emptyDescription')} />
      ) : null}
      {invoices.data && invoices.data.items.length > 0 ? (
        <View style={s.gap} testID="invoice-list">
          {invoices.data.items.map((invoice) => (
            <Card key={invoice.uuid} testID={`invoice-${invoice.uuid}`}>
              <View style={s.gap}>
                <View style={s.between}>
                  <Text weight="semibold" style={s.flex}>
                    {invoice.number}
                  </Text>
                  <Text weight="semibold">{formatMoney(invoice.amount_minor, invoice.currency, i18n.language)}</Text>
                </View>
                <Text variant="small">
                  {invoice.plan_name}
                  {invoice.billing_cycle ? ` · ${t(`billing.cycles.${invoice.billing_cycle}`)}` : ''}
                </Text>
                <Text variant="caption">
                  {t('billing.invoices.issued')}: {formatDay(invoice.issued_at, i18n.language)} · {t('billing.invoices.period')}: {formatDay(invoice.period_start, i18n.language)} –{' '}
                  {formatDay(invoice.period_end, i18n.language)}
                </Text>
                {invoice.payment_status ? (
                  <View style={s.wrapRow}>
                    <PaymentStatusBadge payment={{ status: invoice.payment_status }} />
                    {invoice.transaction_reference ? <Text variant="caption">{t('billing.invoices.reference', { reference: invoice.transaction_reference })}</Text> : null}
                  </View>
                ) : null}
                <InvoiceKind invoice={invoice} />
                {(invoice.credit_notes ?? []).length > 0 ? (
                  <Text variant="caption">{t('billing.invoices.creditNotes', { count: invoice.credit_notes?.length ?? 0 })}</Text>
                ) : null}
                <Button
                  title={t('billing.invoices.downloadPdf')}
                  accessibilityLabel={t('billing.invoices.downloadNumber', { number: invoice.number })}
                  variant="secondary"
                  size="sm"
                  icon={FileText}
                  loading={open.isPending && open.variables?.uuid === invoice.uuid}
                  onPress={() => open.mutate({ uuid: invoice.uuid, number: invoice.number })}
                  testID={`open-invoice-${invoice.uuid}`}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
      {invoices.data ? <Pager pagination={invoices.data.pagination} onChange={setPage} /> : null}
    </>
  );
}

function Refunds() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = usePage('refunds');
  const refunds = useRefunds(page);
  const open = useOpenCreditNote();
  return (
    <>
      <QueryState isPending={refunds.isPending} isError={refunds.isError} error={refunds.error} retrying={refunds.isFetching} onRetry={() => void refunds.refetch()} />
      {open.isError ? <Notice tone="danger" message={t('billing.history.openFailed')} /> : null}
      {refunds.data && refunds.data.items.length === 0 ? (
        <EmptyState icon={Undo2} title={t('billing.refunds.emptyTitle')} description={t('billing.refunds.emptyDescription')} />
      ) : null}
      {refunds.data && refunds.data.items.length > 0 ? (
        <View style={s.gap} testID="refund-list">
          {refunds.data.items.map((refund) => (
            <Card key={refund.uuid} testID={`refund-${refund.uuid}`}>
              <View style={s.gap}>
                <View style={s.between}>
                  <Text weight="semibold" style={s.flex}>
                    {t(`billing.refunds.type.${refund.type}`, { defaultValue: refund.type })}
                  </Text>
                  <Text weight="semibold">{formatMoney(refund.amount_minor, refund.currency, i18n.language)}</Text>
                </View>
                <View style={s.wrapRow}>
                  <RefundStatusBadge status={refund.status} />
                  <Text variant="caption">{formatDay(refund.succeeded_at ?? refund.requested_at, i18n.language)}</Text>
                </View>
                {refund.payment.invoice ? <Text variant="caption">{t('billing.history.invoiceFor', { number: refund.payment.invoice })}</Text> : null}
                {refund.status === 'succeeded' && refund.credit_note_number ? (
                  <Button
                    title={t('billing.refunds.creditNote', { number: refund.credit_note_number })}
                    variant="secondary"
                    size="sm"
                    icon={FileText}
                    loading={open.isPending && open.variables?.uuid === refund.uuid}
                    onPress={() => open.mutate({ uuid: refund.uuid, number: refund.credit_note_number })}
                    testID={`open-credit-note-${refund.uuid}`}
                  />
                ) : (
                  <Text variant="caption">{refund.status === 'failed' ? t('billing.refunds.failed') : t('billing.refunds.waiting')}</Text>
                )}
              </View>
            </Card>
          ))}
        </View>
      ) : null}
      {refunds.data ? <Pager pagination={refunds.data.pagination} onChange={setPage} /> : null}
    </>
  );
}
