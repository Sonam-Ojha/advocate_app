import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { FileCheck2, Plus, Save, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, DateField, Notice, TextField, useToast } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ChoiceChips, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { ClientSelect, type PickedRef } from '@/features/practice/pickers';
import { useClient } from '@/features/practice/queries';
import { tokens } from '@/theme/tokens';

import { feeTotals, hundredthsInput, lineAmount, parseHundredths, parseRupees, rupeesInput, toHundredths } from '../calc';
import { AmountRow, FinanceState, MoneyField, financeReady } from '../components';
import { formatMoney } from '../format';
import { useFee, useSaveFee } from '../queries';
import { financeRoutes } from '../routes';
import { FEE_TYPES, type FeeDetail, type FeeInput, type FeeType } from '../types';
import { themedStyles } from '@/theme/themedStyles';

interface Line {
  description: string;
  quantity: string;
  rate: string;
}

const blank = (value: string) => (value.trim() === '' ? null : value.trim());
const emptyLine = (): Line => ({ description: '', quantity: '1', rate: '' });

/** Create (`…/fees/new[?client=&case=]`) or edit (`…/fees/:uuid/edit`) a fee record. */
export function FeeFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ uuid?: string; client?: string; case?: string }>();
  const existing = useFee(mode === 'edit' ? (params.uuid ?? '') : '');
  const preselected = mode === 'create' ? (params.client ?? '') : '';
  const client = useClient(preselected);
  const title = mode === 'edit' ? t('finance.feeForm.editTitle') : t('finance.feeForm.newTitle');

  if (mode === 'edit' && !(existing.data && financeReady(existing))) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <FinanceState query={existing} />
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
  const start = client.data && !client.data.client.archived ? { uuid: client.data.client.uuid, label: client.data.client.name } : null;
  return <FeeForm title={title} record={existing.data} initialClient={start} initialCase={mode === 'create' ? (params.case ?? '') : ''} />;
}

function FeeForm({ title, record, initialClient, initialCase }: { title: string; record?: FeeDetail; initialClient: PickedRef | null; initialCase: string }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [client, setClient] = useState<PickedRef | null>(record?.client ? { uuid: record.client.uuid, label: record.client.name } : initialClient);
  const [caseUuid, setCaseUuid] = useState(record?.case?.uuid ?? initialCase);
  const [feeTitle, setFeeTitle] = useState(record?.title ?? '');
  const [feeType, setFeeType] = useState<FeeType>(record?.fee_type ?? 'fixed');
  const [lines, setLines] = useState<Line[]>(() =>
    record?.items.length
      ? record.items.map((item) => ({ description: item.description, quantity: hundredthsInput(toHundredths(item.quantity)), rate: rupeesInput(item.rate_minor) }))
      : [emptyLine()],
  );
  const [discount, setDiscount] = useState(record && record.discount_minor > 0 ? rupeesInput(record.discount_minor) : '');
  const [tax, setTax] = useState(record && record.tax_percent > 0 ? hundredthsInput(toHundredths(record.tax_percent)) : '');
  const [issueDate, setIssueDate] = useState(record?.issue_date ?? '');
  const [dueDate, setDueDate] = useState(record?.due_date ?? '');
  const [notes, setNotes] = useState(record?.notes ?? '');
  const [privateNotes, setPrivateNotes] = useState(record?.private_notes ?? '');
  const [number, setNumber] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const clientCases = useClient(client?.uuid ?? '');
  const save = useSaveFee(record?.uuid);
  const errors = { ...fieldErrors(save.error), ...local };
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const currency = record?.currency ?? 'INR';
  const money = (minor: number) => formatMoney(minor, currency, i18n.language);

  const discountMinor = discount.trim() === '' ? 0 : parseRupees(discount);
  const taxHundredths = tax.trim() === '' ? 0 : parseHundredths(tax);
  const parsed = lines.map((line) => ({ quantityHundredths: parseHundredths(line.quantity) ?? 0, rateMinor: parseRupees(line.rate) ?? 0 }));
  const totals = feeTotals(parsed, discountMinor ?? 0, taxHundredths ?? 0);

  const setLine = (index: number, change: Partial<Line>) => setLines((list) => list.map((line, i) => (i === index ? { ...line, ...change } : line)));

  /** Checks what the server would refuse anyway, so the advocate sees it next to the field at once. */
  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {};
    if (!client) found.client = t('finance.feeForm.errors.client');
    if (feeTitle.trim().length < 2) found.title = t('finance.feeForm.errors.title');
    lines.forEach((line, index) => {
      if (line.description.trim() === '') found[`items.${index}.description`] = t('finance.feeForm.errors.description');
      const quantity = parseHundredths(line.quantity);
      if (quantity === null || quantity <= 0) found[`items.${index}.quantity`] = t('finance.feeForm.errors.quantity');
      if (parseRupees(line.rate) === null) found[`items.${index}.rate_minor`] = t('finance.errors.amount');
    });
    if (discountMinor === null) found.discount_minor = t('finance.errors.amount');
    else if (discountMinor > totals.subtotal_minor) found.discount_minor = t('finance.feeForm.errors.discount');
    if (taxHundredths === null || taxHundredths > 10_000) found.tax_percent = t('finance.feeForm.errors.tax');
    return found;
  };

  const submit = (issue: boolean) => {
    const found = validate();
    setLocal(found);
    if (Object.keys(found).length > 0 || !client) return;
    const input: FeeInput = {
      case: caseUuid || null,
      title: feeTitle.trim(),
      fee_type: feeType,
      items: lines.map((line, index) => ({ description: line.description.trim(), quantity: parsed[index].quantityHundredths / 100, rate_minor: parsed[index].rateMinor })),
      discount_minor: discountMinor ?? 0,
      tax_percent: (taxHundredths ?? 0) / 100,
      issue_date: blank(issueDate),
      due_date: blank(dueDate),
      notes: blank(notes),
      private_notes: blank(privateNotes),
    };
    if (!record) {
      input.client = client.uuid;
      if (issue) {
        input.issue = true;
        if (number.trim()) input.number = number.trim();
      }
    }
    save.mutate(input, { onSuccess: (data) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); router.replace(financeRoutes.fee(data.uuid)); } });
  };

  const cases = (clientCases.data?.cases ?? []).filter((item) => !item.archived || item.uuid === caseUuid);

  return (
    <Screen testID="fee-form">
      <Stack.Screen options={{ title }} />
      <Text variant="small">{t('finance.feeForm.description')}</Text>
      {message ? <Notice tone="danger" message={message} testID="fee-form-error" /> : null}

      <Section title={t('finance.feeForm.sectionClient')}>
        <ClientSelect
          label={t('finance.fields.client')}
          value={client}
          onChange={(next) => {
            setClient(next);
            setCaseUuid('');
          }}
          error={errors.client}
          disabled={Boolean(record)}
          hint={record ? t('finance.feeForm.clientFixed') : undefined}
        />
        {client && cases.length > 0 ? (
          <ChoiceChips
            label={t('finance.fields.caseOptional')}
            value={caseUuid}
            onChange={setCaseUuid}
            error={errors.case}
            options={[{ value: '', label: t('finance.feeForm.noCase') }, ...cases.map((item) => ({ value: item.uuid, label: item.title }))]}
            testID="fee-case"
          />
        ) : null}
        <TextField label={t('finance.fields.title')} hint={t('finance.feeForm.titleHint')} value={feeTitle} onChangeText={setFeeTitle} error={errors.title} maxLength={200} />
        <ChoiceChips<FeeType>
          label={t('finance.fields.feeType')}
          value={feeType}
          onChange={setFeeType}
          error={errors.fee_type}
          options={FEE_TYPES.map((value) => ({ value, label: t(`finance.feeType.${value}`) }))}
        />
      </Section>

      <Section title={t('finance.feeForm.sectionItems')} description={t('finance.feeForm.itemsHint')}>
        {errors.items ? <Notice tone="danger" message={errors.items} /> : null}
        {lines.map((line, index) => (
          <View key={index} style={styles.line} testID={`fee-line-${index}`}>
            <TextField
              label={t('finance.feeForm.lineDescription', { number: index + 1 })}
              value={line.description}
              onChangeText={(description) => setLine(index, { description })}
              error={errors[`items.${index}.description`]}
              maxLength={300}
            />
            <TextField
              label={t('finance.feeForm.lineQuantity', { number: index + 1 })}
              value={line.quantity}
              onChangeText={(quantity) => setLine(index, { quantity })}
              error={errors[`items.${index}.quantity`]}
              keyboardType="decimal-pad"
              inputMode="decimal"
            />
            <MoneyField
              label={t('finance.feeForm.lineRate', { number: index + 1 })}
              value={line.rate}
              onChangeText={(rate) => setLine(index, { rate })}
              error={errors[`items.${index}.rate_minor`]}
            />
            <View style={s.between}>
              <Text variant="small" testID={`fee-line-amount-${index}`}>
                {t('finance.feeForm.lineAmount', { amount: money(lineAmount(parsed[index].quantityHundredths, parsed[index].rateMinor)) })}
              </Text>
              {lines.length > 1 ? (
                <Button
                  title={t('finance.feeForm.removeLine', { number: index + 1 })}
                  variant="ghost"
                  size="sm"
                  icon={Trash2}
                  onPress={() => setLines((list) => list.filter((_, i) => i !== index))}
                />
              ) : null}
            </View>
          </View>
        ))}
        <Button title={t('finance.feeForm.addLine')} variant="secondary" size="sm" icon={Plus} disabled={lines.length >= 50} onPress={() => setLines((list) => [...list, emptyLine()])} testID="add-line" />
      </Section>

      <Section title={t('finance.feeForm.sectionTotals')}>
        <MoneyField label={t('finance.fields.discount')} value={discount} onChangeText={setDiscount} error={errors.discount_minor} />
        <TextField
          label={t('finance.fields.taxPercent')}
          hint={t('finance.feeForm.taxHint')}
          value={tax}
          onChangeText={setTax}
          error={errors.tax_percent}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder="0"
        />
        <View style={s.gap} testID="fee-form-totals">
          <AmountRow label={t('finance.totals.subtotal')} value={money(totals.subtotal_minor)} testID="form-subtotal" />
          <AmountRow label={t('finance.totals.discount')} value={`− ${money(totals.discount_minor)}`} />
          <AmountRow label={t('finance.totals.tax')} value={money(totals.tax_minor)} testID="form-tax" />
          <AmountRow label={t('finance.totals.total')} value={money(totals.total_minor)} strong testID="form-total" />
        </View>
        <Text variant="small">{t('finance.feeForm.totalsHint')}</Text>
      </Section>

      <Section title={t('finance.feeForm.sectionDates')} description={t('finance.feeForm.datesHint')}>
        <DateField label={t('finance.fields.issueDate')} value={issueDate} onChange={setIssueDate} error={errors.issue_date} optional testID="issue-date" />
        <DateField label={t('finance.fields.dueDate')} value={dueDate} onChange={setDueDate} error={errors.due_date} optional testID="due-date" />
      </Section>

      <Section title={t('finance.feeForm.sectionNotes')}>
        <TextField label={t('finance.fields.notes')} hint={t('finance.feeForm.notesHint')} value={notes} onChangeText={setNotes} error={errors.notes} multiline style={s.multiline} maxLength={1000} />
        <TextField
          label={t('finance.fields.privateNotes')}
          hint={t('finance.feeForm.privateNotesHint')}
          value={privateNotes}
          onChangeText={setPrivateNotes}
          error={errors.private_notes}
          multiline
          style={s.multiline}
          maxLength={1000}
        />
      </Section>

      {record ? (
        <Button title={t('practice.saveChanges')} icon={Save} block loading={save.isPending} onPress={() => submit(false)} testID="save-fee" />
      ) : (
        <Section title={t('finance.feeForm.sectionSave')} description={t('finance.feeForm.saveHint')}>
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
            title={t('finance.feeForm.saveAndIssue')}
            icon={FileCheck2}
            block
            loading={save.isPending && save.variables?.issue === true}
            disabled={save.isPending}
            onPress={() => submit(true)}
            testID="save-issue-fee"
          />
          <Button
            title={t('finance.feeForm.saveDraft')}
            variant="secondary"
            icon={Save}
            block
            loading={save.isPending && save.variables?.issue !== true}
            disabled={save.isPending}
            onPress={() => submit(false)}
            testID="save-draft-fee"
          />
        </Section>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  line: { gap: tokens.space.sm, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, borderWidth: 1, borderColor: tokens.color.border },
}));
