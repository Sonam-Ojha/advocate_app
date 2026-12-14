import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { FileUp, Pencil, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Notice, useToast } from '@/components/ui';
import { formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { FileTile, OpenFileButton } from '@/features/documents/components';
import { pickDocument } from '@/features/documents/files';
import { formatBytes } from '@/features/documents/format';
import { ConfirmAction, DetailRows, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';

import { AmountRow, FinanceState, financeReady, useCanManageFinance } from '../components';
import { categoryLabel, formatMoney } from '../format';
import { useDeleteEntry, useEntry, useEntryFiles } from '../queries';
import { financeRoutes } from '../routes';
import type { FinanceEntry } from '../types';

const MAX_BILLS = 5;

/** One income or expense entry with its bills (opened through the protected endpoint only). */
export function EntryDetailScreen() {
  const { t } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const query = useEntry(uuid);
  const entry = query.data;

  return (
    <Screen testID="entry-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: entry ? t(`finance.direction.${entry.direction}`) : t('finance.entries.detailTitle') }} />
      <FinanceState query={query} />
      {entry && financeReady(query) ? <EntryView entry={entry} /> : null}
    </Screen>
  );
}

function EntryView({ entry }: { entry: FinanceEntry }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const canManage = useCanManageFinance(undefined);
  const remove = useDeleteEntry(entry.uuid);
  const files = useEntryFiles(entry.uuid);
  const message = formError(remove.error ?? files.add.error ?? files.remove.error, t('practice.saveError'), t('auth.networkError'));

  const addBill = async () => {
    const picked = await pickDocument();
    if (picked) files.add.mutate(picked);
  };

  return (
    <>
      <Section title={entry.description} testID="entry-summary">
        <View style={s.wrapRow}>
          <Badge tone={entry.direction === 'income' ? 'success' : 'warning'} label={t(`finance.direction.${entry.direction}`)} />
          <Badge label={categoryLabel(entry.category, entry.custom_category?.name, t)} />
        </View>
        <AmountRow label={t('finance.fields.amount')} value={formatMoney(entry.amount_minor, entry.currency, i18n.language)} strong testID="entry-amount" />
        <DetailRows
          items={[
            { label: t('finance.fields.date'), value: formatDate(entry.entry_date, i18n.language) },
            { label: entry.direction === 'income' ? t('finance.fields.receivedFrom') : t('finance.fields.paidTo'), value: entry.party },
            { label: t('finance.fields.method'), value: entry.method ? t(`finance.method.${entry.method}`) : null },
            { label: t('finance.fields.reference'), value: entry.reference },
            { label: t('finance.fields.case'), value: entry.case?.title },
            { label: t('finance.fields.client'), value: entry.client?.name },
            { label: t('finance.entries.createdBy'), value: entry.created_by },
            { label: t('finance.entries.createdAt'), value: formatDateTime(entry.created_at, i18n.language) },
          ]}
        />
        {canManage ? (
          <View style={s.wrapRow}>
            <Link href={financeRoutes.editEntry(entry.uuid)} asChild>
              <Button title={t('practice.edit')} variant="secondary" size="sm" icon={Pencil} testID="edit-entry" />
            </Link>
            <ConfirmAction
              label={t('practice.delete')}
              question={t('finance.entries.deleteQuestion')}
              confirmLabel={t('practice.delete')}
              variant="danger"
              icon={Trash2}
              pending={remove.isPending}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => { toast.show({ message: t('ux.toast.deleted'), tone: 'success' }); router.replace(financeRoutes.entries); } })}
            />
          </View>
        ) : null}
      </Section>

      {message ? <Notice tone="danger" message={message} testID="entry-error" /> : null}

      <Section title={t('finance.entries.billsTitle')} description={t('finance.entries.billsHint')} testID="entry-bills">
        {entry.files.length === 0 ? <Text variant="small">{t('finance.entries.noBills')}</Text> : null}
        {entry.files.map((file) => (
          <View key={file.uuid} style={s.gap} testID={`bill-${file.uuid}`}>
            <View style={s.wrapRow}>
              <FileTile extension={file.extension} />
              <View style={s.flex}>
                <Text weight="medium" numberOfLines={2}>
                  {file.name}
                </Text>
                <Text variant="caption">{formatBytes(file.size_bytes, i18n.language)}</Text>
              </View>
            </View>
            <View style={s.wrapRow}>
              <OpenFileButton path={`/finance/entries/${entry.uuid}/files/${file.uuid}`} fileName={file.name} variant="secondary" testID={`open-bill-${file.uuid}`} />
              {canManage ? (
                <ConfirmAction
                  label={t('finance.entries.removeBill')}
                  question={t('finance.entries.removeBillQuestion', { name: file.name })}
                  confirmLabel={t('finance.entries.removeBill')}
                  variant="danger"
                  icon={Trash2}
                  pending={files.remove.isPending && files.remove.variables === file.uuid}
                  onConfirm={() => files.remove.mutate(file.uuid)}
                />
              ) : null}
            </View>
          </View>
        ))}
        {canManage ? (
          <Button
            title={t('finance.entries.addBill')}
            variant="secondary"
            size="sm"
            icon={FileUp}
            loading={files.add.isPending}
            disabled={files.add.isPending || entry.files.length >= MAX_BILLS}
            onPress={() => void addBill()}
            testID="add-bill"
          />
        ) : null}
      </Section>
    </>
  );
}
