import { Link, Stack } from 'expo-router';
import { FilePlus2, FileText, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCurrentPractice } from '@/features/chambers/queries';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, EmptyState, TextField } from '@/components/ui';
import { ChoiceChips, Pager, QueryState, practiceStyles as s, ClearFiltersButton } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';

import { DocumentRow } from '../components';
import { useDocuments } from '../queries';
import { documentRoutes } from '../routes';
import { DOCUMENT_CATEGORIES, FILE_TYPES, type DocumentCategory, type FileType } from '../types';

type StateFilter = 'active' | 'archived';
type SharedFilter = '' | 'yes' | 'no';

/** Advocate: every document they can open, searched by title, tags, file name and the text inside. */
export function DocumentsListScreen() {
  const { t } = useTranslation();
  const { can } = useCurrentPractice();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [category, setCategory] = useState<'' | DocumentCategory>('');
  const [type, setType] = useState<'' | FileType>('');
  const [shared, setShared] = useState<SharedFilter>('');
  const [state, setState] = useState<StateFilter>('active');
  const [page, setPage] = usePage(JSON.stringify([q, category, type, shared, state]));

  const query = useDocuments({ q, category, type, shared, state, sort: 'recent', page });
  const data = query.data;
  const filtered = Boolean(q || category || type || shared || state !== 'active');
  const clearFilters = () => {
    setSearch('');
    setCategory('');
    setType('');
    setShared('');
    setState('active');
  };

  return (
    <Screen testID="documents-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('documents.title') }} />
      <View style={s.gap}>
        <Text variant="small">{t('documents.description')}</Text>
        {can('documents.upload') ? (
          <Link href={documentRoutes.newDocument()} asChild>
            <Button title={t('documents.add')} icon={FilePlus2} testID="new-document" />
          </Link>
        ) : null}
      </View>

      <Card>
        <TextField
          label={t('documents.search')}
          placeholder={t('documents.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
          testID="documents-search"
        />
        <ChoiceChips<'' | DocumentCategory>
          label={t('documents.fields.category')}
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: t('practice.filters.any') }, ...DOCUMENT_CATEGORIES.map((v) => ({ value: v, label: t(`documents.category.${v}`) }))]}
          testID="category-filter"
        />
        <ChoiceChips<'' | FileType>
          label={t('documents.filters.type')}
          value={type}
          onChange={setType}
          options={[{ value: '', label: t('practice.filters.any') }, ...FILE_TYPES.map((v) => ({ value: v, label: t(`documents.fileType.${v}`) }))]}
          testID="type-filter"
        />
        <ChoiceChips<SharedFilter>
          label={t('documents.filters.shared')}
          value={shared}
          onChange={setShared}
          options={[
            { value: '', label: t('practice.filters.any') },
            { value: 'yes', label: t('documents.filters.sharedYes') },
            { value: 'no', label: t('documents.filters.sharedNo') },
          ]}
        />
        <ChoiceChips<StateFilter>
          label={t('practice.filters.state')}
          value={state}
          onChange={setState}
          options={[
            { value: 'active', label: t('practice.filters.stateActive') },
            { value: 'archived', label: t('practice.filters.stateArchived') },
          ]}
        />
      </Card>

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />

      {data ? (
        data.items.length === 0 ? (
          <Card>
            {filtered ? (
              <EmptyState icon={SearchX} title={t('documents.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={FileText} title={t('documents.emptyTitle')} description={t('documents.emptyDescription')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard} testID="documents-list">
            {data.items.map((item, index) => (
              <DocumentRow key={item.uuid} item={item} first={index === 0} />
            ))}
          </Card>
        )
      ) : null}

      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Screen>
  );
}
