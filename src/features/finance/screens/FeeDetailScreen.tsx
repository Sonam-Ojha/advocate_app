import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ban, BellRing, FileCheck2, HandCoins, Pencil, Trash2, WalletCards } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField, useToast } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { OpenFileButton } from '@/features/documents/components';
import { ConfirmAction, DetailRows, LinkRow, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';

import { hundredthsInput, toHundredths } from '../calc';
import { Actions, AmountRow, FeeStatusBadge, FinanceState, financeReady } from '../components';
import { formatMoney } from '../format';
import { useDeleteFee, useFee, useFeeAction } from '../queries';
import { financeRoutes } from '../routes';
import type { FeeDetail } from '../types';

/**
 * One fee record / invoice: lines, totals, what was received, and the actions
 * the server allows (`can.*`). Nothing here marks an invoice paid: payments
 * are recorded on their own screen and the status comes back from the server.
 */
export function FeeDetailScreen() {
  const { t } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const query = useFee(uuid);
  const fee = query.data;

  return (
    <Screen testID="fee-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: fee?.number ?? t('finance.fee.title') }} />
      <FinanceState query={query} />
      {fee && financeReady(query) ? <FeeView fee={fee} /> : null}
    </Screen>
  );
}

function FeeView({ fee }: { fee: FeeDetail }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const action = useFeeAction(fee.uuid);
  const remove = useDeleteFee(fee.uuid);
  const [panel, setPanel] = useState<'issue' | 'cancel' | null>(null);
  const [number, setNumber] = useState('');
  const [reason, setReason] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const money = (minor: number) => formatMoney(minor, fee.currency, i18n.language);
  const errors = fieldErrors(action.error);
  const message = formError(action.error ?? remove.error, t('practice.saveError'), t('auth.networkError'));
  const busy = action.isPending || remove.isPending;

  const run = (input: Parameters<typeof action.mutate>[0], success: string) => {
    setDone(null);
    action.mutate(input, {
      onSuccess: () => {
        setPanel(null);
        setDone(success);
      },
    });
  };

  return (
    <>
      <Section title={fee.title} description={t(`finance.feeType.${fee.fee_type}`)} testID="fee-summary">
        <View style={s.wrapRow}>
          <FeeStatusBadge fee={fee} />
          <Text variant="small">{fee.number ?? t('finance.fees.noNumber')}</Text>
        </View>
        <DetailRows
          items={[
            { label: t('finance.fields.client'), value: fee.client?.name },
            { label: t('finance.fields.case'), value: fee.case?.title },
            { label: t('finance.fields.issueDate'), value: formatDate(fee.issue_date, i18n.language) },
            { label: t('finance.fields.dueDate'), value: formatDate(fee.due_date, i18n.language) },
            { label: t('finance.fee.lastReminded'), value: formatDateTime(fee.last_reminded_at, i18n.language) },
            { label: t('finance.fee.cancelReason'), value: fee.cancel_reason },
          ]}
        />
      </Section>

      {done ? <Notice tone="success" message={done} testID="fee-done" /> : null}
      {message ? <Notice tone="danger" message={message} testID="fee-error" /> : null}

      <Section title={t('finance.fee.actions')} testID="fee-actions">
        <Actions>
          {fee.can.record_payment ? (
            <Link href={financeRoutes.newPayment({ fee: fee.uuid })} asChild>
              <Button title={t('finance.payments.record')} size="sm" icon={HandCoins} testID="record-payment" />
            </Link>
          ) : null}
          {fee.can.issue ? <Button title={t('finance.fee.issue')} size="sm" icon={FileCheck2} disabled={busy} onPress={() => setPanel(panel === 'issue' ? null : 'issue')} testID="issue-fee" /> : null}
          {fee.can.edit ? (
            <Link href={financeRoutes.editFee(fee.uuid)} asChild>
              <Button title={t('practice.edit')} variant="secondary" size="sm" icon={Pencil} testID="edit-fee" />
            </Link>
          ) : null}
          {fee.can.remind ? (
            <Button
              title={t('finance.fee.remind')}
              variant="secondary"
              size="sm"
              icon={BellRing}
              disabled={!fee.client_reachable || busy}
              loading={action.isPending && action.variables?.action === 'remind'}
              onPress={() => run({ action: 'remind' }, t('finance.fee.reminderSent'))}
              testID="remind-fee"
            />
          ) : null}
          {fee.can.cancel ? (
            <Button title={t('finance.fee.cancel')} variant="secondary" size="sm" icon={Ban} disabled={busy} onPress={() => setPanel(panel === 'cancel' ? null : 'cancel')} testID="cancel-fee" />
          ) : null}
        </Actions>
        {fee.can.remind && !fee.client_reachable ? (
          <Text variant="small" testID="remind-unavailable">
            {t('finance.fee.remindUnavailable')}
          </Text>
        ) : null}

        {fee.can.apply_advance ? (
          <View style={s.gap} testID="apply-advance">
            <Text variant="small">{t('finance.fee.advanceAvailable', { amount: money(fee.client_advance_minor) })}</Text>
            <ConfirmAction
              label={t('finance.fee.applyAdvance')}
              question={t('finance.fee.applyAdvanceQuestion', { amount: money(Math.min(fee.client_advance_minor, fee.balance_minor)) })}
              confirmLabel={t('finance.fee.applyAdvance')}
              icon={WalletCards}
              pending={action.isPending && action.variables?.action === 'apply-advance'}
              onConfirm={() => run({ action: 'apply-advance' }, t('finance.fee.advanceApplied'))}
            />
          </View>
        ) : null}

        {panel === 'issue' && fee.can.issue ? (
          <View style={s.gap} testID="issue-panel">
            <Text variant="small">{t('finance.fee.issueHint')}</Text>
            <TextField
              label={t('finance.fee.ownNumber')}
              hint={t('finance.fee.ownNumberHint')}
              value={number}
              onChangeText={setNumber}
              error={errors.number}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={40}
            />
            <Button
              title={t('finance.fee.issueConfirm')}
              icon={FileCheck2}
              loading={action.isPending && action.variables?.action === 'issue'}
              disabled={busy}
              onPress={() => run(number.trim() ? { action: 'issue', number: number.trim() } : { action: 'issue' }, t('finance.fee.issued'))}
              testID="confirm-issue"
            />
          </View>
        ) : null}

        {panel === 'cancel' && fee.can.cancel ? (
          <View style={s.gap} testID="cancel-panel">
            <Text variant="small">{t('finance.fee.cancelHint')}</Text>
            <TextField label={t('finance.fee.cancelReason')} value={reason} onChangeText={setReason} error={errors.reason} maxLength={300} />
            <Button
              title={t('finance.fee.cancelConfirm')}
              variant="danger"
              icon={Ban}
              loading={action.isPending && action.variables?.action === 'cancel'}
              disabled={busy || reason.trim().length < 3}
              onPress={() => run({ action: 'cancel', reason: reason.trim() }, t('finance.fee.cancelled'))}
              testID="confirm-cancel"
            />
          </View>
        ) : null}

        {fee.can.delete ? (
          <ConfirmAction
            label={t('finance.fee.deleteDraft')}
            question={t('finance.fee.deleteQuestion')}
            confirmLabel={t('practice.delete')}
            variant="danger"
            icon={Trash2}
            pending={remove.isPending}
            onConfirm={() => remove.mutate(undefined, { onSuccess: () => { toast.show({ message: t('ux.toast.deleted'), tone: 'success' }); router.replace(financeRoutes.fees); } })}
          />
        ) : null}

        <OpenFileButton
          path={`/finance/fees/${fee.uuid}/pdf`}
          fileName={`invoice-${fee.number ?? 'draft'}.pdf`}
          label={fee.status === 'draft' ? t('finance.fee.downloadDraft') : t('finance.fee.downloadInvoice')}
          variant="secondary"
          download
          testID="download-invoice"
        />
      </Section>

      <Section title={t('finance.fee.items')} testID="fee-items">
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
        <View style={s.gap} testID="fee-totals">
          <AmountRow label={t('finance.totals.subtotal')} value={money(fee.subtotal_minor)} />
          {fee.discount_minor > 0 ? <AmountRow label={t('finance.totals.discount')} value={`− ${money(fee.discount_minor)}`} /> : null}
          {fee.tax_minor > 0 || fee.tax_percent > 0 ? (
            <AmountRow label={t('finance.totals.taxPercent', { percent: hundredthsInput(toHundredths(fee.tax_percent)) })} value={money(fee.tax_minor)} />
          ) : null}
          <AmountRow label={t('finance.totals.total')} value={money(fee.total_minor)} strong testID="fee-total" />
          {fee.status === 'issued' ? (
            <>
              <AmountRow label={t('finance.totals.paid')} value={money(fee.paid_minor)} testID="fee-paid" />
              <AmountRow label={t('finance.totals.balance')} value={money(fee.balance_minor)} strong tone={fee.payment_status === 'overdue' ? 'danger' : 'default'} testID="fee-balance" />
            </>
          ) : null}
        </View>
      </Section>

      <Section title={t('finance.fee.payments')} testID="fee-payments">
        {fee.payments.length === 0 ? <Text variant="small">{t('finance.fee.noPayments')}</Text> : null}
        {fee.payments.map((payment, index) => (
          <View key={payment.uuid} style={s.gap}>
            <LinkRow href={financeRoutes.payment(payment.uuid)} first={index === 0} label={payment.receipt_number} testID={`fee-payment-${payment.uuid}`}>
              <View style={s.between}>
                <Text weight="medium" style={s.flex}>
                  {payment.receipt_number}
                </Text>
                <Text weight="semibold">{money(payment.amount_minor)}</Text>
              </View>
              <Text variant="caption">
                {formatDate(payment.paid_on, i18n.language)} · {t(`finance.method.${payment.method}`)}
              </Text>
            </LinkRow>
            <OpenFileButton
              path={`/finance/payments/${payment.uuid}/receipt`}
              fileName={`receipt-${payment.receipt_number}.pdf`}
              label={t('finance.payments.downloadReceiptNumber', { number: payment.receipt_number })}
              variant="ghost"
              download
              testID={`receipt-${payment.uuid}`}
            />
          </View>
        ))}
      </Section>

      {fee.notes || fee.private_notes ? (
        <Section title={t('finance.fee.notesTitle')} testID="fee-notes">
          <DetailRows
            items={[
              { label: t('finance.fields.notes'), value: fee.notes },
              { label: t('finance.fields.privateNotes'), value: fee.private_notes },
            ]}
          />
        </Section>
      ) : null}
    </>
  );
}
