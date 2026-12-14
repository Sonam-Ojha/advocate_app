import { Stack } from 'expo-router';
import { Save } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { DetailRows, Section, practiceStyles as s } from '@/features/practice/components';

import { FinanceState, ToggleRow, financeReady, useCanManageFinance } from '../components';
import { useFinanceSettings, useSaveFinanceSettings } from '../queries';
import type { FinanceSettings, FinanceSettingsInput } from '../types';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());
const WHOLE = /^\d{1,4}$/;
const COUNTER = /^\d{1,9}$/;

/** Settings → Fees and finance → Settings: invoice and receipt numbers, due days, reminders and what is printed on invoices. */
export function FinanceSettingsScreen() {
  const { t } = useTranslation();
  const query = useFinanceSettings();
  return (
    <Screen testID="finance-settings-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.settings.title') }} />
      <Text variant="small">{t('finance.settings.description')}</Text>
      <FinanceState query={query} />
      {query.data && financeReady(query) ? <SettingsForm settings={query.data} /> : null}
    </Screen>
  );
}

function SettingsForm({ settings }: { settings: FinanceSettings }) {
  const { t } = useTranslation();
  const canManage = useCanManageFinance(settings.can_manage);
  const save = useSaveFinanceSettings();
  const [text, setText] = useState({
    invoice_prefix: settings.invoice_prefix,
    invoice_next_number: String(settings.invoice_next_number),
    receipt_prefix: settings.receipt_prefix,
    receipt_next_number: String(settings.receipt_next_number),
    number_padding: String(settings.number_padding),
    default_due_days: String(settings.default_due_days),
    reminder_days: settings.reminder_days.join(', '),
    overdue_reminder_every: String(settings.overdue_reminder_every),
    business_name: settings.business_name ?? '',
    business_address: settings.business_address ?? '',
    tax_label: settings.tax_label ?? '',
    tax_id: settings.tax_id ?? '',
    invoice_terms: settings.invoice_terms ?? '',
  });
  const [withYear, setWithYear] = useState(settings.number_with_year);
  const [reminders, setReminders] = useState(settings.reminders_enabled);
  const [local, setLocal] = useState<Record<string, string>>({});
  const errors = { ...fieldErrors(save.error), ...local };
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));

  type Key = keyof typeof text;
  const field = (key: Key) => ({
    value: text[key],
    onChangeText: (value: string) => setText((current) => ({ ...current, [key]: value })),
    error: errors[key],
    editable: canManage,
  });
  const number = (key: Key) => ({ ...field(key), keyboardType: 'number-pad' as const, inputMode: 'numeric' as const });

  const submit = () => {
    const found: Record<string, string> = {};
    for (const key of ['invoice_next_number', 'receipt_next_number', 'number_padding', 'default_due_days', 'overdue_reminder_every'] as const) {
      if (!(key.endsWith('next_number') ? COUNTER : WHOLE).test(text[key].trim())) found[key] = t('finance.settings.errors.whole');
    }
    const days = text.reminder_days
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '');
    if (days.some((part) => !/^\d{1,3}$/.test(part))) found.reminder_days = t('finance.settings.errors.reminderDays');
    setLocal(found);
    if (Object.keys(found).length > 0) return;

    const input: FinanceSettingsInput = {
      invoice_prefix: text.invoice_prefix.trim(),
      invoice_next_number: Number(text.invoice_next_number),
      receipt_prefix: text.receipt_prefix.trim(),
      receipt_next_number: Number(text.receipt_next_number),
      number_padding: Number(text.number_padding),
      number_with_year: withYear,
      default_due_days: Number(text.default_due_days),
      reminders_enabled: reminders,
      reminder_days: days.map(Number),
      overdue_reminder_every: Number(text.overdue_reminder_every),
      business_name: blank(text.business_name),
      business_address: blank(text.business_address),
      tax_label: blank(text.tax_label),
      tax_id: blank(text.tax_id),
      invoice_terms: blank(text.invoice_terms),
    };
    save.mutate(input);
  };

  return (
    <>
      {canManage ? null : <Notice message={t('finance.settings.readOnly')} testID="finance-settings-readonly" />}
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess ? <Notice tone="success" message={t('finance.settings.saved')} testID="finance-settings-saved" /> : null}

      <Section title={t('finance.settings.numbering')} description={t('finance.settings.numberingHint')} testID="numbering-section">
        <DetailRows
          items={[
            { label: t('finance.settings.nextInvoice'), value: settings.next_invoice_preview },
            { label: t('finance.settings.nextReceipt'), value: settings.next_receipt_preview },
          ]}
        />
        <Text variant="small">{t('finance.settings.previewHint')}</Text>
        <TextField label={t('finance.settings.invoicePrefix')} autoCapitalize="characters" autoCorrect={false} maxLength={12} {...field('invoice_prefix')} />
        <TextField label={t('finance.settings.invoiceNext')} {...number('invoice_next_number')} />
        <TextField label={t('finance.settings.receiptPrefix')} autoCapitalize="characters" autoCorrect={false} maxLength={12} {...field('receipt_prefix')} />
        <TextField label={t('finance.settings.receiptNext')} {...number('receipt_next_number')} />
        <TextField label={t('finance.settings.padding')} hint={t('finance.settings.paddingHint')} {...number('number_padding')} />
        <ToggleRow
          label={t('finance.settings.withYear')}
          description={t('finance.settings.withYearHint')}
          value={withYear}
          onChange={setWithYear}
          disabled={!canManage}
          error={errors.number_with_year}
          testID="number-with-year"
        />
      </Section>

      <Section title={t('finance.settings.dueAndReminders')} testID="reminders-section">
        <TextField label={t('finance.settings.dueDays')} hint={t('finance.settings.dueDaysHint')} {...number('default_due_days')} />
        <ToggleRow
          label={t('finance.settings.remindersEnabled')}
          description={t('finance.settings.remindersHint')}
          value={reminders}
          onChange={setReminders}
          disabled={!canManage}
          error={errors.reminders_enabled}
          testID="reminders-enabled"
        />
        <TextField label={t('finance.settings.reminderDays')} hint={t('finance.settings.reminderDaysHint')} {...field('reminder_days')} keyboardType="numbers-and-punctuation" />
        <TextField label={t('finance.settings.overdueEvery')} hint={t('finance.settings.overdueEveryHint')} {...number('overdue_reminder_every')} />
      </Section>

      <Section title={t('finance.settings.business')} description={t('finance.settings.businessHint')} testID="business-section">
        <TextField label={t('finance.settings.businessName')} hint={t('finance.settings.businessNameHint', { name: settings.business_name_default })} maxLength={200} {...field('business_name')} />
        <TextField label={t('finance.settings.businessAddress')} multiline style={s.multiline} maxLength={500} {...field('business_address')} />
        <TextField label={t('finance.settings.taxLabel')} hint={t('finance.settings.taxLabelHint')} maxLength={30} {...field('tax_label')} />
        <TextField label={t('finance.settings.taxId')} autoCapitalize="characters" autoCorrect={false} maxLength={40} {...field('tax_id')} />
        <TextField label={t('finance.settings.terms')} hint={t('finance.settings.termsHint')} multiline style={s.multiline} maxLength={1000} {...field('invoice_terms')} />
      </Section>

      {canManage ? <Button title={t('practice.saveChanges')} icon={Save} block loading={save.isPending} disabled={save.isPending} onPress={submit} testID="save-finance-settings" /> : null}
    </>
  );
}
