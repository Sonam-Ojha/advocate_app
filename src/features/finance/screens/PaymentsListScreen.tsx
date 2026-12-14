import { Link, Stack } from 'expo-router';
import { HandCoins, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, DateField, EmptyState } from '@/components/ui';
import { ChoiceChips, LinkRow, Pager, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { usePage } from '@/features/practice/hooks';

import { FinanceState, financeReady, useCanManageFinance } from '../components';
import { formatMoney } from '../format';
import { usePayments } from '../queries';
import { financeRoutes } from '../routes';
import { PAYMENT_METHODS, type PaymentMethod } from '../types';

type Kind = '' | 'advance' | 'voided';

/** Settings → Fees and finance → Payments: every payment received, with its receipt. */
export function PaymentsListScreen() {
  const { t, i18n } = useTranslation();
  const [method, setMethod] = useState<'' | PaymentMethod>('');
  const [kind, setKind] = useState<Kind>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = usePage(JSON.stringify([method, kind, from, to]));
  const query = usePayments({ method, kind, from, to, page });
  const data = query.data;
  const canManage = useCanManageFinance(data?.can_manage);
  const filtered = Boolean(method || kind || from || to);
  const clearFilters = () => {
    setMethod('');
    setKind('');
    setFrom('');
    setTo('');
  };

  return (
    <Screen testID="payments-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.payments.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('finance.payments.description')}</Text>
        {canManage && financeReady(query) ? (
          <Link href={financeRoutes.newPayment()} asChild>
            <Button title={t('finance.payments.recordAdvance')} icon={HandCoins} testID="record-advance" />
          </Link>
        ) : null}
      </View>

      <FinanceState query={query} />

      {data && financeReady(query) ? (
        <>
          <Card>
            <ChoiceChips<'' | PaymentMethod>
              label={t('finance.fields.method')}
              value={method}
              onChange={setMethod}
              options={[{ value: '', label: t('finance.filters.all') }, ...PAYMENT_METHODS.map((value) => ({ value, label: t(`finance.method.${value}`) }))]}
              testID="method-filter"
            />
            <ChoiceChips<Kind>
              label={t('finance.payments.kind')}
              value={kind}
              onChange={setKind}
              options={[
                { value: '', label: t('finance.filters.all') },
                { value: 'advance', label: t('finance.payments.kindAdvance') },
                { value: 'voided', label: t('finance.payments.kindVoided') },
              ]}
              testID="kind-filter"
            />
            <DateField label={t('finance.filters.from')} value={from} onChange={setFrom} optional testID="payments-from" />
            <DateField label={t('finance.filters.to')} value={to} onChange={setTo} optional testID="payments-to" />
          </Card>

          {data.items.length === 0 ? (
            <Card>
              {filtered ? (
                <EmptyState icon={SearchX} title={t('finance.payments.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
              ) : (
                <EmptyState icon={HandCoins} title={t('finance.payments.emptyTitle')} description={t('finance.payments.emptyDescription')} />
              )}
            </Card>
          ) : (
            <Card padding="none" style={s.listCard} testID="payments-list">
              {data.items.map((payment, index) => (
                <LinkRow key={payment.uuid} href={financeRoutes.payment(payment.uuid)} first={index === 0} label={payment.receipt_number} testID={`payment-row-${payment.uuid}`}>
                  <View style={s.between}>
                    <Text weight="semibold" style={s.flex}>
                      {payment.receipt_number}
                    </Text>
                    <Text weight="semibold">{formatMoney(payment.amount_minor, payment.currency, i18n.language)}</Text>
                  </View>
                  <Text variant="small" numberOfLines={1}>
                    {[payment.client?.name, formatDate(payment.paid_on, i18n.language), t(`finance.method.${payment.method}`)].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={s.wrapRow}>
                    {payment.voided ? <Badge tone="danger" label={t('finance.payments.voided')} /> : null}
                    {!payment.voided && payment.unallocated_minor > 0 ? (
                      <Badge tone="primary" label={t('finance.payments.advanceHeld', { amount: formatMoney(payment.unallocated_minor, payment.currency, i18n.language) })} />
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
