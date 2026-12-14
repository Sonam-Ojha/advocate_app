import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { HandCoins } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, DateField, Notice, TextField, useToast } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ChoiceChips, DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { todayIso } from '@/features/practice/format';
import { ClientSelect, type PickedRef } from '@/features/practice/pickers';
import { useClient } from '@/features/practice/queries';
import { ApiError } from '@/lib/api/client';
import { isIsoDate } from '@/lib/dates';

import { parseRupees, rupeesInput } from '../calc';
import { FinanceState, MoneyField, financeReady } from '../components';
import { formatMoney, newRequestId } from '../format';
import { useFee, useRecordPayment } from '../queries';
import { financeRoutes } from '../routes';
import { PAYMENT_METHODS, type FeeDetail, type PaymentInput, type PaymentMethod } from '../types';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/**
 * Record a payment received from a client: for an invoice (`?fee=`) or as an
 * advance (`?client=`, or a client chosen here). The advocate records what
 * they received; no money moves through the app.
 */
export function PaymentFormScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ fee?: string; client?: string }>();
  const feeUuid = params.fee ?? '';
  const fee = useFee(feeUuid);
  const preselected = feeUuid ? '' : (params.client ?? '');
  const client = useClient(preselected);
  const title = feeUuid ? t('finance.payments.recordTitle') : t('finance.payments.advanceTitle');

  if (feeUuid && !(fee.data && financeReady(fee))) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <FinanceState query={fee} />
      </Screen>
    );
  }
  if (preselected && client.isPending) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending isError={false} onRetry={() => undefined} />
      </Screen>
    );
  }
  const start = client.data ? { uuid: client.data.client.uuid, label: client.data.client.name } : null;
  return <PaymentForm title={title} fee={feeUuid ? fee.data : undefined} initialClient={start} />;
}

function PaymentForm({ title, fee, initialClient }: { title: string; fee?: FeeDetail; initialClient: PickedRef | null }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  // One id for this attempt: made when the screen opens and sent with every retry, so the
  // server records the payment once however often the request is repeated.
  const [requestId] = useState(newRequestId);
  const [client, setClient] = useState<PickedRef | null>(initialClient);
  const [amount, setAmount] = useState(fee && fee.balance_minor > 0 ? rupeesInput(fee.balance_minor) : '');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paidOn, setPaidOn] = useState(todayIso());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const record = useRecordPayment();
  const duplicate = record.error instanceof ApiError && record.error.status === 409 && record.error.code === 'payment_duplicate';
  const errors = { ...fieldErrors(record.error), ...local };
  const message = formError(record.error, t('practice.saveError'), t('auth.networkError'));
  const currency = fee?.currency ?? 'INR';
  const amountMinor = parseRupees(amount);
  const extra = fee && amountMinor !== null ? amountMinor - fee.balance_minor : 0;

  const build = (): PaymentInput | null => {
    const found: Record<string, string> = {};
    if (!fee && !client) found.client = t('finance.payments.errors.client');
    if (amountMinor === null || amountMinor <= 0) found.amount_minor = t('finance.errors.amount');
    if (!isIsoDate(paidOn)) found.paid_on = t('finance.errors.date');
    else if (paidOn > todayIso()) found.paid_on = t('finance.errors.futureDate');
    setLocal(found);
    if (Object.keys(found).length > 0 || amountMinor === null) return null;
    return {
      request_id: requestId,
      ...(fee ? { fee: fee.uuid } : { client: client?.uuid ?? null }),
      amount_minor: amountMinor,
      method,
      paid_on: paidOn,
      reference: blank(reference),
      notes: blank(notes),
    };
  };

  const submit = (confirmDuplicate = false) => {
    if (record.isPending) return;
    const input = build();
    if (!input) return;
    record.mutate(confirmDuplicate ? { ...input, confirm_duplicate: true } : input, {
      onSuccess: (payment) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); router.replace(financeRoutes.payment(payment.uuid)); },
    });
  };

  return (
    <Screen testID="payment-form">
      <Stack.Screen options={{ title }} />
      <Text variant="small">{t('finance.payments.formDescription')}</Text>

      {fee ? (
        <Section title={t('finance.payments.forInvoice')} testID="payment-fee">
          <DetailRows
            items={[
              { label: t('finance.fields.invoice'), value: [fee.number, fee.title].filter(Boolean).join(' · ') },
              { label: t('finance.fields.client'), value: fee.client?.name },
              { label: t('finance.totals.total'), value: formatMoney(fee.total_minor, currency, i18n.language) },
              { label: t('finance.totals.balance'), value: formatMoney(fee.balance_minor, currency, i18n.language) },
            ]}
          />
        </Section>
      ) : null}

      <Section title={t('finance.payments.details')}>
        {!fee ? (
          <>
            <Notice message={t('finance.payments.advanceNote')} />
            <ClientSelect label={t('finance.fields.client')} value={client} onChange={setClient} error={errors.client} />
          </>
        ) : null}
        <MoneyField
          label={t('finance.fields.amount')}
          value={amount}
          onChangeText={setAmount}
          error={errors.amount_minor}
          hint={fee ? t('finance.payments.aboveBalance') : undefined}
          testID="payment-amount"
        />
        {fee && extra > 0 ? (
          <Notice tone="warning" message={t('finance.payments.extraAdvance', { amount: formatMoney(extra, currency, i18n.language) })} testID="payment-extra" />
        ) : null}
        <ChoiceChips<PaymentMethod>
          label={t('finance.fields.method')}
          value={method}
          onChange={setMethod}
          error={errors.method}
          options={PAYMENT_METHODS.map((value) => ({ value, label: t(`finance.method.${value}`) }))}
          testID="payment-method"
        />
        <DateField label={t('finance.fields.paidOn')} value={paidOn} onChange={setPaidOn} error={errors.paid_on} hint={t('finance.payments.dateHint')} maximumDate={todayIso()} testID="paid-on" />
        <TextField label={t('finance.fields.reference')} hint={t('finance.payments.referenceHint')} value={reference} onChangeText={setReference} error={errors.reference} maxLength={120} autoCorrect={false} />
        <TextField label={t('finance.fields.notesOptional')} value={notes} onChangeText={setNotes} error={errors.notes} multiline style={s.multiline} maxLength={500} />
      </Section>

      {message && !duplicate ? <Notice tone="danger" message={message} testID="payment-error" /> : null}
      {duplicate ? (
        <View style={s.gap} testID="payment-duplicate">
          <Notice tone="warning" title={t('finance.payments.duplicateTitle')} message={record.error?.message || t('finance.payments.duplicateFallback')} />
          <Button
            title={t('finance.payments.recordAnyway')}
            variant="secondary"
            loading={record.isPending}
            disabled={record.isPending}
            onPress={() => submit(true)}
            testID="record-anyway"
          />
        </View>
      ) : null}

      <Button title={t('finance.payments.save')} icon={HandCoins} block loading={record.isPending} disabled={record.isPending} onPress={() => submit(false)} testID="save-payment" />
    </Screen>
  );
}
