import { Stack } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Notice, SegmentedControl, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ConfirmAction, Section, practiceStyles as s } from '@/features/practice/components';

import { FinanceState, financeReady, useCanManageFinance } from '../components';
import { categoryLabel } from '../format';
import { useCategoryMutations, useFinanceCategories } from '../queries';
import type { FinanceCategories, FinanceDirection } from '../types';

/** Income and expense categories: the built-in ones, and the practice's own (add / remove). */
export function CategoriesScreen() {
  const { t } = useTranslation();
  const query = useFinanceCategories();
  return (
    <Screen testID="categories-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('finance.categories.title') }} />
      <Text variant="small">{t('finance.categories.description')}</Text>
      <FinanceState query={query} />
      {query.data && financeReady(query) ? <Categories data={query.data} /> : null}
    </Screen>
  );
}

function Categories({ data }: { data: FinanceCategories }) {
  const { t } = useTranslation();
  const canManage = useCanManageFinance(data.can_manage);
  const { add, remove } = useCategoryMutations();
  const [direction, setDirection] = useState<FinanceDirection>('expense');
  const [name, setName] = useState('');
  const errors = fieldErrors(add.error);
  const message = formError(add.error ?? remove.error, t('practice.saveError'), t('auth.networkError'));
  const custom = data.custom.filter((item) => item.direction === direction);

  return (
    <>
      <SegmentedControl<FinanceDirection>
        label={t('finance.fields.direction')}
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'expense', label: t('finance.direction.expense') },
          { value: 'income', label: t('finance.direction.income') },
        ]}
        testID="category-direction"
      />
      {message ? <Notice tone="danger" message={message} /> : null}

      <Section title={t('finance.categories.builtIn')} testID="built-in-categories">
        <View style={s.wrapRow}>
          {data.built_in[direction].map((category) => (
            <Badge key={category} tone="primary" label={categoryLabel(category, null, t)} />
          ))}
        </View>
      </Section>

      <Section title={t('finance.categories.custom')} description={t('finance.categories.customHint')} testID="custom-categories">
        {custom.length === 0 ? <Text variant="small">{t('finance.categories.empty')}</Text> : null}
        {custom.map((item) => (
          <View key={item.uuid} style={s.gap} testID={`category-${item.uuid}`}>
            <View style={s.wrapRow}>
              <Text weight="medium">{item.name}</Text>
              {item.is_active ? null : <Badge label={t('finance.categories.inactive')} />}
            </View>
            {canManage && item.is_active ? (
              <ConfirmAction
                label={t('finance.categories.remove')}
                question={t('finance.categories.removeQuestion', { name: item.name })}
                confirmLabel={t('finance.categories.remove')}
                variant="danger"
                icon={Trash2}
                pending={remove.isPending && remove.variables === item.uuid}
                onConfirm={() => remove.mutate(item.uuid)}
              />
            ) : null}
          </View>
        ))}
        {canManage ? (
          <View style={s.gap}>
            <TextField label={t('finance.categories.name')} value={name} onChangeText={setName} error={errors.name} maxLength={60} />
            <Button
              title={t('finance.categories.add')}
              variant="secondary"
              size="sm"
              icon={Plus}
              loading={add.isPending}
              disabled={add.isPending || name.trim() === ''}
              onPress={() => add.mutate({ direction, name: name.trim() }, { onSuccess: () => setName('') })}
              testID="add-category"
            />
          </View>
        ) : null}
      </Section>
    </>
  );
}
