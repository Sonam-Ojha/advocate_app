import { Link, Stack } from 'expo-router';
import { Paperclip, SearchX, Tags, TrendingDown, TrendingUp, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, DateField, EmptyState, SegmentedControl, TextField } from '@/components/ui';
import { ChoiceChips, LinkRow, Pager, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { tokens } from '@/theme/tokens';

import { AmountRow, FinanceState, financeReady, useCanManageFinance } from '../components';
import { categoryLabel, formatMoney } from '../format';
import { useEntries, useFinanceCategories } from '../queries';
import { financeRoutes } from '../routes';
import type { FinanceCategory, FinanceDirection } from '../types';

type Direction = '' | FinanceDirection;
/** '' (any), a built-in category, or `custom:<uuid>`. */
type CategoryFilter = string;

/**
 * Settings → Fees and finance → Income and expenses: other income and the
 * practice's expenses. Fees received from clients are not entered here: they
 * come from the recorded payments.
 */
export function EntriesListScreen() {
  const { t, i18n } = useTranslation();
  const [direction, setDirection] = useState<Direction>('');
  const [category, setCategory] = useState<CategoryFilter>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [page, setPage] = usePage(JSON.stringify([direction, category, from, to, q]));
  const custom = category.startsWith('custom:') ? category.slice(7) : '';
  const query = useEntries({
    direction,
    category: custom ? '' : (category as FinanceCategory | ''),
    custom_category: custom || undefined,
    from,
    to,
    q,
    page,
  });
  const data = query.data;
  const ready = financeReady(query);
  const categories = useFinanceCategories(ready);
  const canManage = useCanManageFinance(data?.can_manage);
  const filtered = Boolean(direction || category || from || to || q);
  const clearFilters = () => {
    setDirection('');
    setCategory('');
    setFrom('');
    setTo('');
    setSearch('');
  };
  const currency = data?.items[0]?.currency ?? 'INR';

  const builtIn = categories.data ? (direction ? categories.data.built_in[direction] : [...categories.data.built_in.income, ...categories.data.built_in.expense]) : [];
  const customOptions = (categories.data?.custom ?? []).filter((item) => !direction || item.direction === direction);

  return (
    <Screen testID="entries-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.entries.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('finance.entries.description')}</Text>
        {ready ? (
          <View style={s.wrapRow}>
            {canManage ? (
              <>
                <Link href={financeRoutes.newEntry('expense')} asChild>
                  <Button title={t('finance.entries.addExpense')} size="sm" icon={TrendingDown} testID="add-expense" />
                </Link>
                <Link href={financeRoutes.newEntry('income')} asChild>
                  <Button title={t('finance.entries.addIncome')} variant="secondary" size="sm" icon={TrendingUp} testID="add-income" />
                </Link>
              </>
            ) : null}
            <Link href={financeRoutes.categories} asChild>
              <Button title={t('finance.categories.open')} variant="ghost" size="sm" icon={Tags} testID="open-categories" />
            </Link>
          </View>
        ) : null}
      </View>

      <FinanceState query={query} />

      {data && ready ? (
        <>
          <Card>
            <SegmentedControl<Direction>
              label={t('finance.entries.direction')}
              value={direction}
              onChange={(next) => {
                setDirection(next);
                setCategory('');
              }}
              options={[
                { value: '', label: t('finance.filters.all') },
                { value: 'income', label: t('finance.direction.income') },
                { value: 'expense', label: t('finance.direction.expense') },
              ]}
              testID="direction-filter"
            />
            <TextField
              label={t('finance.entries.search')}
              placeholder={t('finance.entries.searchPlaceholder')}
              value={search}
              onChangeText={setSearch}
              autoCorrect={false}
              returnKeyType="search"
            />
            <ChoiceChips<CategoryFilter>
              label={t('finance.fields.category')}
              value={category}
              onChange={setCategory}
              options={[
                { value: '', label: t('finance.filters.all') },
                ...builtIn.map((value) => ({ value, label: categoryLabel(value, null, t) })),
                ...customOptions.map((item) => ({ value: `custom:${item.uuid}`, label: item.name })),
              ]}
              testID="category-filter"
            />
            <DateField label={t('finance.filters.from')} value={from} onChange={setFrom} optional testID="entries-from" />
            <DateField label={t('finance.filters.to')} value={to} onChange={setTo} optional testID="entries-to" />
          </Card>

          {direction ? (
            <Card testID="entries-total">
              <AmountRow
                label={t(direction === 'income' ? 'finance.entries.totalIncome' : 'finance.entries.totalExpense')}
                value={formatMoney(data.total_minor, currency, i18n.language)}
                strong
                testID="entries-total-amount"
              />
            </Card>
          ) : null}

          {data.items.length === 0 ? (
            <Card>
              {filtered ? (
                <EmptyState icon={SearchX} title={t('finance.entries.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
              ) : (
                <EmptyState icon={Wallet} title={t('finance.entries.emptyTitle')} description={t('finance.entries.emptyDescription')} />
              )}
            </Card>
          ) : (
            <Card padding="none" style={s.listCard} testID="entries-list">
              {data.items.map((entry, index) => (
                <LinkRow key={entry.uuid} href={financeRoutes.entry(entry.uuid)} first={index === 0} label={entry.description} testID={`entry-row-${entry.uuid}`}>
                  <View style={s.between}>
                    <Text weight="semibold" style={s.flex} numberOfLines={2}>
                      {entry.description}
                    </Text>
                    <Text weight="semibold" tone={entry.direction === 'income' ? 'success' : 'warning'}>
                      {entry.direction === 'income' ? '+' : '−'} {formatMoney(entry.amount_minor, entry.currency, i18n.language)}
                    </Text>
                  </View>
                  <Text variant="small" numberOfLines={1}>
                    {[formatDate(entry.entry_date, i18n.language), categoryLabel(entry.category, entry.custom_category?.name, t), entry.party].filter(Boolean).join(' · ')}
                  </Text>
                  {entry.case || entry.files.length > 0 ? (
                    <View style={s.wrapRow}>
                      {entry.case ? <Text variant="caption">{entry.case.title}</Text> : null}
                      {entry.files.length > 0 ? (
                        <View style={s.wrapRow}>
                          <Paperclip size={14} color={tokens.color.muted} />
                          <Text variant="caption">{t('finance.entries.bills', { count: entry.files.length })}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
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
