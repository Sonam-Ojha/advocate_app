import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Save } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, DateField, Notice, SegmentedControl, TextField, useToast } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import type { PickedFile } from '@/features/documents/types';
import { ChoiceChips, Section } from '@/features/practice/components';
import { todayIso } from '@/features/practice/format';
import { CaseSelect, type PickedRef } from '@/features/practice/pickers';
import { isIsoDate } from '@/lib/dates';

import { parseRupees, rupeesInput } from '../calc';
import { FinanceState, MoneyField, PickedFiles, financeReady } from '../components';
import { categoryLabel } from '../format';
import { useEntry, useFinanceCategories, useSaveEntry } from '../queries';
import { financeRoutes } from '../routes';
import type { EntryInput, FinanceCategories, FinanceCategory, FinanceDirection, FinanceEntry, PaymentMethod } from '../types';

/** Bills per entry (FINANCE_ENTRY_MAX_FILES; the server checks again). */
const MAX_BILLS = 5;
const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/** Create (`…/entries/new?direction=`) or edit (`…/entries/:uuid/edit`) an income or expense entry. */
export function EntryFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ uuid?: string; direction?: string }>();
  const existing = useEntry(mode === 'edit' ? (params.uuid ?? '') : '');
  const categories = useFinanceCategories();
  const title = mode === 'edit' ? t('finance.entryForm.editTitle') : t('finance.entryForm.newTitle');

  if (mode === 'edit' && !(existing.data && financeReady(existing))) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <FinanceState query={existing} />
      </Screen>
    );
  }
  if (!(categories.data && financeReady(categories))) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <FinanceState query={categories} />
      </Screen>
    );
  }
  return <EntryForm title={title} record={existing.data} categories={categories.data} initialDirection={params.direction === 'income' ? 'income' : 'expense'} />;
}

function EntryForm({
  title,
  record,
  categories,
  initialDirection,
}: {
  title: string;
  record?: FinanceEntry;
  categories: FinanceCategories;
  initialDirection: FinanceDirection;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [direction, setDirection] = useState<FinanceDirection>(record?.direction ?? initialDirection);
  // A built-in category, or `custom:<uuid>`.
  const [category, setCategory] = useState<string>(record ? (record.custom_category ? `custom:${record.custom_category.uuid}` : record.category) : '');
  const [date, setDate] = useState(record?.entry_date ?? todayIso());
  const [amount, setAmount] = useState(record ? rupeesInput(record.amount_minor) : '');
  const [description, setDescription] = useState(record?.description ?? '');
  const [party, setParty] = useState(record?.party ?? '');
  const [method, setMethod] = useState<'' | PaymentMethod>(record?.method ?? '');
  const [reference, setReference] = useState(record?.reference ?? '');
  const [linkedCase, setLinkedCase] = useState<PickedRef | null>(record?.case ? { uuid: record.case.uuid, label: record.case.title } : null);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [local, setLocal] = useState<Record<string, string>>({});
  const save = useSaveEntry(record?.uuid);
  const errors = { ...fieldErrors(save.error), ...local };
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));

  const custom = categories.custom.filter((item) => item.direction === direction && (item.is_active || `custom:${item.uuid}` === category));
  const options = [
    ...categories.built_in[direction].map((value) => ({ value: value as string, label: categoryLabel(value, null, t) })),
    ...custom.map((item) => ({ value: `custom:${item.uuid}`, label: item.name })),
  ];

  const submit = () => {
    const found: Record<string, string> = {};
    const amountMinor = parseRupees(amount);
    if (!category) found.category = t('finance.entryForm.errors.category');
    if (amountMinor === null || amountMinor <= 0) found.amount_minor = t('finance.errors.amount');
    if (!isIsoDate(date)) found.entry_date = t('finance.errors.date');
    else if (date > todayIso()) found.entry_date = t('finance.errors.futureDate');
    if (description.trim() === '') found.description = t('finance.entryForm.errors.description');
    setLocal(found);
    if (Object.keys(found).length > 0 || amountMinor === null) return;

    const isCustom = category.startsWith('custom:');
    const input: EntryInput = {
      direction,
      ...(isCustom ? { custom_category: category.slice(7), category: null } : { category: category as FinanceCategory, custom_category: null }),
      entry_date: date,
      amount_minor: amountMinor,
      description: description.trim(),
      party: blank(party),
      method: method || null,
      reference: blank(reference),
      case: linkedCase?.uuid ?? null,
    };
    save.mutate({ input, files }, { onSuccess: (entry) => { toast.show({ message: t('ux.toast.saved'), tone: 'success' }); router.replace(financeRoutes.entry(entry.uuid)); } });
  };

  return (
    <Screen testID="entry-form">
      <Stack.Screen options={{ title }} />
      <Text variant="small">{t('finance.entryForm.description')}</Text>
      {message ? <Notice tone="danger" message={message} testID="entry-form-error" /> : null}

      <Section title={t('finance.entryForm.sectionEntry')}>
        {record ? (
          <Text variant="small">{t('finance.entryForm.directionFixed', { direction: t(`finance.direction.${direction}`) })}</Text>
        ) : (
          <SegmentedControl<FinanceDirection>
            label={t('finance.fields.direction')}
            value={direction}
            onChange={(next) => {
              setDirection(next);
              setCategory('');
            }}
            options={[
              { value: 'expense', label: t('finance.direction.expense') },
              { value: 'income', label: t('finance.direction.income') },
            ]}
            testID="entry-direction"
          />
        )}
        {direction === 'income' ? <Notice message={t('finance.entryForm.incomeNote')} /> : null}
        <ChoiceChips
          label={t('finance.fields.category')}
          value={category}
          onChange={setCategory}
          error={errors.category ?? errors.custom_category}
          options={options}
          testID="entry-category"
        />
        <DateField label={t('finance.fields.date')} value={date} onChange={setDate} error={errors.entry_date} maximumDate={todayIso()} testID="entry-date" />
        <MoneyField label={t('finance.fields.amount')} value={amount} onChangeText={setAmount} error={errors.amount_minor} testID="entry-amount" />
        <TextField label={t('finance.fields.description')} value={description} onChangeText={setDescription} error={errors.description} maxLength={300} />
      </Section>

      <Section title={t('finance.entryForm.sectionDetails')}>
        <TextField
          label={direction === 'income' ? t('finance.fields.receivedFrom') : t('finance.fields.paidTo')}
          value={party}
          onChangeText={setParty}
          error={errors.party}
          maxLength={200}
        />
        <ChoiceChips<'' | PaymentMethod>
          label={t('finance.fields.methodOptional')}
          value={method}
          onChange={setMethod}
          error={errors.method}
          options={[{ value: '', label: t('finance.entryForm.noMethod') }, ...categories.methods.map((value) => ({ value, label: t(`finance.method.${value}`) }))]}
        />
        <TextField label={t('finance.fields.reference')} value={reference} onChangeText={setReference} error={errors.reference} maxLength={120} autoCorrect={false} />
        <CaseSelect label={t('finance.fields.caseOptional')} value={linkedCase} onChange={setLinkedCase} error={errors.case} hint={t('finance.entryForm.caseHint')} />
      </Section>

      {record ? null : (
        <Section title={t('finance.entryForm.sectionBills')}>
          <PickedFiles label={t('finance.entryForm.bills')} hint={t('finance.entryForm.billsHint', { count: MAX_BILLS })} files={files} onChange={setFiles} max={MAX_BILLS} errors={errors} />
        </Section>
      )}

      <Button title={record ? t('practice.saveChanges') : t('finance.entryForm.save')} icon={Save} block loading={save.isPending} disabled={save.isPending} onPress={submit} testID="save-entry" />
    </Screen>
  );
}
