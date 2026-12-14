import { Stack } from 'expo-router';
import { FileText, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card, EmptyState, TextField } from '@/components/ui';
import { ChoiceChips, Pager, QueryState, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';

import { ClientDocumentRow } from '../components';
import { useMyDocuments } from '../queries';
import { DOCUMENT_CATEGORIES, type DocumentCategory } from '../types';

/** Client portal: documents the advocate shared with the client. */
export function MyDocumentsScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [category, setCategory] = useState<'' | DocumentCategory>('');
  const [page, setPage] = usePage(JSON.stringify([q, category]));
  const query = useMyDocuments({ q, category, page });
  const data = query.data;
  const filtered = Boolean(q || category);
  const clearFilters = () => {
    setSearch('');
    setCategory('');
  };

  return (
    <Screen testID="my-documents-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('documents.client.title') }} />
      <Text variant="small">{t('documents.client.description')}</Text>
      <Card>
        <TextField
          label={t('documents.search')}
          placeholder={t('documents.client.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ChoiceChips<'' | DocumentCategory>
          label={t('documents.fields.category')}
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: t('practice.filters.any') }, ...DOCUMENT_CATEGORIES.map((v) => ({ value: v, label: t(`documents.category.${v}`) }))]}
        />
      </Card>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />

      {data ? (
        data.items.length === 0 ? (
          <Card>
            {filtered ? (
              <EmptyState icon={SearchX} title={t('documents.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={FileText} title={t('documents.client.emptyTitle')} description={t('documents.client.emptyDescription')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard} testID="my-documents-list">
            {data.items.map((item, index) => (
              <ClientDocumentRow key={item.uuid} item={item} first={index === 0} />
            ))}
          </Card>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}
