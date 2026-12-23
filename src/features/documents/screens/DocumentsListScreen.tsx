import { Stack, router } from 'expo-router';
import { FilePlus2, FileText, SearchX, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { BottomSheet, Button, Card, EmptyState, SearchBar } from '@/components/ui';
import { useCurrentPractice } from '@/features/chambers/queries';
import { ChoiceChips, ClearFiltersButton, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { fabClearance } from '@/features/shell/fab';
import { useFloatingAction } from '@/features/shell/useFloatingAction';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { DocumentRow } from '../components';
import { useDocuments } from '../queries';
import { documentRoutes } from '../routes';
import { DOCUMENT_CATEGORIES, FILE_TYPES, type DocumentCategory, type FileType } from '../types';

type StateFilter = 'active' | 'archived';
type SharedFilter = '' | 'yes' | 'no';

const c = tokens.color;

/**
 * Advocate: every document they can open, searched by title, tags, file name and the text inside.
 * Redesigned 2026-12-22: a count heading, the search bar with a Filters button (file type, shared, archived in a sheet),
 * one scrollable row of categories and "Add documents" as the floating button.
 */
export function DocumentsListScreen() {
  const { t } = useTranslation();
  const { can } = useCurrentPractice();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [category, setCategory] = useState<'' | DocumentCategory>('');
  const [type, setType] = useState<'' | FileType>('');
  const [shared, setShared] = useState<SharedFilter>('');
  const [state, setState] = useState<StateFilter>('active');
  const [sheet, setSheet] = useState(false);
  const [page, setPage] = usePage(JSON.stringify([q, category, type, shared, state]));

  const query = useDocuments({ q, category, type, shared, state, sort: 'recent', page });
  const data = query.data;
  const filtered = Boolean(q || category || type || shared || state !== 'active');
  // Filters kept in the sheet, counted on its button.
  const sheetFilters = [type, shared, state !== 'active'].filter(Boolean).length;
  const clearSheet = () => {
    setType('');
    setShared('');
    setState('active');
  };
  const clearFilters = () => {
    setSearch('');
    setCategory('');
    clearSheet();
  };
  const canUpload = can('documents.upload');

  const openNew = useCallback(() => router.push(documentRoutes.newDocument()), []);
  const onScroll = useFloatingAction({ key: 'documents-new', label: t('documents.add'), icon: FilePlus2, onPress: openNew, testID: 'new-document', enabled: canUpload });

  return (
    <Screen testID="documents-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()} onScroll={onScroll}>
      <Stack.Screen options={{ title: t('documents.title') }} />

      <Text variant="title" weight="bold">
        {data ? t('documents.count', { count: data.pagination.total }) : t('documents.title')}
      </Text>

      <View style={styles.searchRow}>
        <View style={s.flex}>
          <SearchBar
            label={t('documents.search')}
            placeholder={t('documents.searchPlaceholder')}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            testID="documents-search"
          />
        </View>
        <Pressable
          onPress={() => setSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={t('documents.filters.open')}
          hitSlop={4}
          style={({ pressed }) => [styles.filterButton, sheetFilters > 0 && styles.filterButtonOn, pressed && styles.filterPressed]}
          testID="documents-filters"
        >
          <SlidersHorizontal size={20} color={sheetFilters > 0 ? c.primary : c.foreground} />
          {sheetFilters > 0 ? (
            <View style={styles.filterCount}>
              <Text variant="caption" weight="bold" style={styles.filterCountText}>
                {String(sheetFilters)}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <ChoiceChips<'' | DocumentCategory>
        label={t('documents.fields.category')}
        hideLabel
        scrollable
        value={category}
        onChange={setCategory}
        options={[{ value: '', label: t('practice.filters.stateAll') }, ...DOCUMENT_CATEGORIES.map((v) => ({ value: v, label: t(`documents.category.${v}`) }))]}
        testID="category-filter"
      />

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
      {canUpload ? <View style={styles.fabRoom} /> : null}

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={t('documents.filters.title')}
        testID="documents-filter-sheet"
        footer={
          <View style={styles.sheetActions}>
            <View style={s.flex}>
              <Button title={t('documents.filters.clear')} variant="secondary" block disabled={sheetFilters === 0} onPress={clearSheet} testID="documents-filters-clear" />
            </View>
            <View style={s.flex}>
              <Button title={t('documents.filters.done')} block onPress={() => setSheet(false)} testID="documents-filters-done" />
            </View>
          </View>
        }
      >
        <View style={styles.sheetBody}>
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
            testID="shared-filter"
          />
          <ChoiceChips<StateFilter>
            label={t('practice.filters.state')}
            value={state}
            onChange={setState}
            options={[
              { value: 'active', label: t('practice.filters.stateActive') },
              { value: 'archived', label: t('practice.filters.stateArchived') },
            ]}
            testID="state-filter"
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    searchRow: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.sm },
    filterButton: {
      width: tokens.layout.touchTarget + 4,
      height: tokens.layout.touchTarget + 4,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: tokens.radius.control,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    filterButtonOn: { borderColor: c.primary, backgroundColor: c.primarySoft },
    filterPressed: { backgroundColor: c.primarySoft },
    filterCount: {
      position: 'absolute',
      top: -6,
      right: -6,
      minWidth: 20,
      height: 20,
      paddingHorizontal: 4,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.primary,
    },
    filterCountText: { color: c.primaryForeground },
    sheetBody: { gap: tokens.space.md },
    sheetActions: { flex: 1, alignSelf: 'stretch', width: '100%', flexDirection: 'row', gap: tokens.space.sm },
    fabRoom: { height: fabClearance(1) },
  }),
);
