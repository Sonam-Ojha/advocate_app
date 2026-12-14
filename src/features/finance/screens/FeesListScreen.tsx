import { Link, Stack } from 'expo-router';
import { FilePlus2, ReceiptText, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState, TextField } from '@/components/ui';
import { ChoiceChips, LinkRow, Pager, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';

import { FeeStatusBadge, FinanceState, financeReady, useCanManageFinance } from '../components';
import { formatMoney } from '../format';
import { useFees } from '../queries';
import { financeRoutes } from '../routes';
import { FEE_FILTERS, type FeeFilter } from '../types';

type Filter = '' | FeeFilter;

/** Settings → Fees and finance → Fees: fee records and invoices with search, a status filter and pages. */
export function FeesListScreen() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [status, setStatus] = useState<Filter>('');
  const [page, setPage] = usePage(JSON.stringify([q, status]));
  const query = useFees({ q, status, page });
  const data = query.data;
  const canManage = useCanManageFinance(data?.can_manage);
  const filtered = Boolean(q || status);
  const clearFilters = () => {
    setSearch('');
    setStatus('');
  };

  return (
    <Screen testID="fees-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.fees.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('finance.fees.description')}</Text>
        {canManage && financeReady(query) ? (
          <Link href={financeRoutes.newFee()} asChild>
            <Button title={t('finance.fees.add')} icon={FilePlus2} testID="new-fee" />
          </Link>
        ) : null}
      </View>

      <FinanceState query={query} />

      {data && financeReady(query) ? (
        <>
          <Card>
            <TextField
              label={t('finance.fees.search')}
              placeholder={t('finance.fees.searchPlaceholder')}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
              returnKeyType="search"
            />
            <ChoiceChips<Filter>
              label={t('finance.fees.filter')}
              value={status}
              onChange={setStatus}
              options={[{ value: '', label: t('finance.filters.all') }, ...FEE_FILTERS.map((value) => ({ value, label: t(`finance.feeFilter.${value}`) }))]}
              testID="fee-filter"
            />
          </Card>

          {data.items.length === 0 ? (
            <Card>
              {filtered ? (
                <EmptyState icon={SearchX} title={t('finance.fees.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
              ) : (
                <EmptyState icon={ReceiptText} title={t('finance.fees.emptyTitle')} description={t('finance.fees.emptyDescription')} />
              )}
            </Card>
          ) : (
            <Card padding="none" style={s.listCard} testID="fees-list">
              {data.items.map((fee, index) => (
                <LinkRow key={fee.uuid} href={financeRoutes.fee(fee.uuid)} first={index === 0} label={fee.title} testID={`fee-row-${fee.uuid}`}>
                  <View style={s.between}>
                    <Text weight="semibold" style={s.flex} numberOfLines={2}>
                      {fee.title}
                    </Text>
                    <Text weight="semibold">{formatMoney(fee.total_minor, fee.currency, i18n.language)}</Text>
                  </View>
                  <Text variant="small" numberOfLines={1}>
                    {[fee.number ?? t('finance.fees.noNumber'), fee.client?.name, fee.case?.title].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={s.wrapRow}>
                    <FeeStatusBadge fee={fee} />
                    {fee.status === 'issued' && fee.balance_minor > 0 ? (
                      <Text variant="caption" tone={fee.payment_status === 'overdue' ? 'danger' : 'muted'}>
                        {t('finance.fees.balanceLine', { amount: formatMoney(fee.balance_minor, fee.currency, i18n.language) })}
                        {fee.due_date ? ` · ${t('finance.fees.dueLine', { date: formatDate(fee.due_date, i18n.language) })}` : ''}
                      </Text>
                    ) : null}
                  </View>
                </LinkRow>
              ))}
            </Card>
          )}
          <Pager pagination={data.pagination} onChange={setPage} />
        </>
      ) : null}
    </Screen>
  );
}
