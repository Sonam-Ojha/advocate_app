import { Stack, useLocalSearchParams } from 'expo-router';
import { Ban } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { OpenFileButton } from '@/features/documents/components';
import { ConfirmAction, DetailRows, LinkRow, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';

import { AmountRow, FinanceState, financeReady, useCanManageFinance } from '../components';
import { formatMoney } from '../format';
import { usePayment, useVoidPayment } from '../queries';
import { financeRoutes } from '../routes';
import type { ClientPayment } from '../types';

/** One payment: its receipt, the invoices it was applied to, and "void" (a payment is never deleted). */
export function PaymentDetailScreen() {
  const { t } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const query = usePayment(uuid);
  const payment = query.data;

  return (
    <Screen testID="finance-payment-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: payment?.receipt_number ?? t('finance.payments.detailTitle') }} />
      <FinanceState query={query} />
      {payment && financeReady(query) ? <PaymentView payment={payment} /> : null}
    </Screen>
  );
}

function PaymentView({ payment }: { payment: ClientPayment }) {
  const { t, i18n } = useTranslation();
  const canManage = useCanManageFinance(undefined);
  const voiding = useVoidPayment(payment.uuid);
  const [reason, setReason] = useState('');
  const money = (minor: number) => formatMoney(minor, payment.currency, i18n.language);
  const errors = fieldErrors(voiding.error);
  const message = formError(voiding.error, t('practice.saveError'), t('auth.networkError'));

  return (
    <>
      <Section title={payment.receipt_number} testID="payment-summary">
        <View style={s.wrapRow}>
          {payment.voided ? <Badge tone="danger" label={t('finance.payments.voided')} testID="payment-voided" /> : <Badge tone="success" label={t('finance.payments.received')} />}
          {payment.is_advance ? <Badge tone="primary" label={t('finance.payments.advance')} /> : null}
        </View>
        <View style={s.gap}>
          <AmountRow label={t('finance.fields.amount')} value={money(payment.amount_minor)} strong testID="payment-amount" />
          <AmountRow label={t('finance.payments.allocated')} value={money(payment.allocated_minor)} />
          <AmountRow label={t('finance.payments.unallocated')} value={money(payment.unallocated_minor)} />
        </View>
        <DetailRows
          items={[
            { label: t('finance.fields.client'), value: payment.client?.name },
            { label: t('finance.fields.case'), value: payment.case?.title },
            { label: t('finance.fields.paidOn'), value: formatDate(payment.paid_on, i18n.language) },
            { label: t('finance.fields.method'), value: t(`finance.method.${payment.method}`) },
            { label: t('finance.fields.reference'), value: payment.reference },
            { label: t('finance.fields.notes'), value: payment.notes },
            { label: t('finance.payments.recordedBy'), value: payment.recorded_by },
            { label: t('finance.payments.recordedAt'), value: formatDateTime(payment.created_at, i18n.language) },
          ]}
        />
        {payment.voided ? (
          <Notice
            tone="warning"
            title={t('finance.payments.voidedTitle')}
            message={[formatDateTime(payment.voided.at, i18n.language), payment.voided.reason].filter(Boolean).join(' · ')}
            testID="void-notice"
          />
        ) : null}
        <OpenFileButton
          path={`/finance/payments/${payment.uuid}/receipt`}
          fileName={`receipt-${payment.receipt_number}.pdf`}
          label={t('finance.payments.downloadReceipt')}
          variant="secondary"
          download
          testID="download-receipt"
        />
      </Section>

      <Section title={t('finance.payments.allocations')} description={t('finance.payments.allocationsHint')} testID="payment-allocations">
        {payment.allocations.length === 0 ? <Text variant="small">{t('finance.payments.noAllocations')}</Text> : null}
        <View>
          {payment.allocations.map((row, index) =>
            row.fee ? (
              <LinkRow key={`${row.fee}-${index}`} href={financeRoutes.fee(row.fee)} first={index === 0} label={row.number ?? row.title ?? ''} testID={`allocation-${row.fee}`}>
                <View style={s.between}>
                  <Text weight="medium" style={s.flex}>
                    {[row.number, row.title].filter(Boolean).join(' · ')}
                  </Text>
                  <Text weight="semibold">{money(row.amount_minor)}</Text>
                </View>
              </LinkRow>
            ) : (
              <AmountRow key={`row-${index}`} label={[row.number, row.title].filter(Boolean).join(' · ')} value={money(row.amount_minor)} />
            ),
          )}
        </View>
      </Section>

      {canManage && !payment.voided ? (
        <Section title={t('finance.payments.voidTitle')} description={t('finance.payments.voidHint')} testID="void-section">
          {message ? <Notice tone="danger" message={message} /> : null}
          <TextField label={t('finance.payments.voidReason')} value={reason} onChangeText={setReason} error={errors.reason} maxLength={300} />
          {reason.trim().length >= 3 ? (
            <ConfirmAction
              label={t('finance.payments.void')}
              question={t('finance.payments.voidQuestion', { number: payment.receipt_number })}
              confirmLabel={t('finance.payments.void')}
              variant="danger"
              icon={Ban}
              pending={voiding.isPending}
              onConfirm={() => voiding.mutate(reason.trim())}
            />
          ) : (
            <Button title={t('finance.payments.void')} variant="secondary" size="sm" icon={Ban} disabled testID="void-disabled" />
          )}
        </Section>
      ) : null}
    </>
  );
}
