import { router } from 'expo-router';
import { ListChecks, ListPlus, SearchX, SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { BottomSheet, Button, Card, EmptyState, Notice, SearchBar } from '@/components/ui';
import { ChoiceChips, ClearFiltersButton, Pager, QueryState, practiceStyles as s } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { fabClearance } from '@/features/shell/fab';
import { useFloatingAction } from '@/features/shell/useFloatingAction';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { RowList, TaskRow } from '../components';
import { useTasks, useToggleTask } from '../queries';
import { taskRoutes } from '../routes';
import { TASK_PRIORITIES, type TaskPriority } from '../types';

type StatusFilter = 'active' | 'open' | 'in_progress' | 'completed' | 'all';
type DueFilter = '' | 'today' | 'week' | 'overdue' | 'upcoming' | 'none';

const c = tokens.color;

/**
 * Advocate tasks: search, status chips, priority / due filters in a sheet, complete toggle and pages.
 * Redesigned 2026-12-22 like Documents: "New task" is the floating button.
 */
export function TasksView() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search);
  const [status, setStatus] = useState<StatusFilter>('active');
  const [priority, setPriority] = useState<'' | TaskPriority>('');
  const [due, setDue] = useState<DueFilter>('');
  const [sheet, setSheet] = useState(false);
  const [page, setPage] = usePage(JSON.stringify([q, status, priority, due]));
  const query = useTasks({ q, status, priority, due, page });
  const toggle = useToggleTask();
  const data = query.data;
  const filtered = Boolean(q || status !== 'active' || priority || due);
  const sheetFilters = [priority, due].filter(Boolean).length;
  const clearSheet = () => {
    setPriority('');
    setDue('');
  };
  const clearFilters = () => {
    setSearch('');
    setStatus('active');
    clearSheet();
  };

  const openNew = useCallback(() => router.push(taskRoutes.newTask()), []);
  useFloatingAction({ key: 'tasks-new', label: t('tasks.add'), icon: ListPlus, onPress: openNew, testID: 'new-task' });

  return (
    <View style={s.gap} testID="tasks-view">
      <View style={styles.searchRow}>
        <View style={s.flex}>
          <SearchBar label={t('tasks.search')} placeholder={t('tasks.searchPlaceholder')} value={search} onChangeText={setSearch} autoCorrect={false} testID="tasks-search" />
        </View>
        <Pressable
          onPress={() => setSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={t('tasks.filters.open')}
          hitSlop={4}
          style={({ pressed }) => [styles.filterButton, sheetFilters > 0 && styles.filterButtonOn, pressed && styles.filterPressed]}
          testID="tasks-filters"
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

      <ChoiceChips<StatusFilter>
        label={t('tasks.fields.status')}
        hideLabel
        scrollable
        value={status}
        onChange={setStatus}
        testID="task-status-filter"
        options={[
          { value: 'active', label: t('tasks.filters.active') },
          { value: 'open', label: t('tasks.status.open') },
          { value: 'in_progress', label: t('tasks.status.in_progress') },
          { value: 'completed', label: t('tasks.status.completed') },
          { value: 'all', label: t('tasks.filters.all') },
        ]}
      />

      {toggle.isError ? <Notice tone="danger" message={t('practice.saveError')} /> : null}
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {data ? (
        data.items.length === 0 ? (
          <Card>
            {filtered ? (
              <EmptyState icon={SearchX} title={t('tasks.noMatchesTitle')} description={t('practice.noMatches')} action={<ClearFiltersButton onPress={clearFilters} />} />
            ) : (
              <EmptyState icon={ListChecks} title={t('tasks.emptyTitle')} description={t('tasks.emptyDescription')} />
            )}
          </Card>
        ) : (
          <Card padding="none" style={s.listCard}>
            <RowList label={t('tasks.title')} testID="task-list">
              {data.items.map((task, index) => (
                <TaskRow
                  key={task.uuid}
                  task={task}
                  first={index === 0}
                  pending={toggle.isPending && toggle.variables?.uuid === task.uuid}
                  onToggle={(done) => toggle.mutate({ uuid: task.uuid, done })}
                />
              ))}
            </RowList>
          </Card>
        )
      ) : null}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
      <View style={styles.fabRoom} />

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={t('tasks.filters.title')}
        testID="tasks-filter-sheet"
        footer={
          <View style={styles.sheetActions}>
            <View style={s.flex}>
              <Button title={t('documents.filters.clear')} variant="secondary" block disabled={sheetFilters === 0} onPress={clearSheet} testID="tasks-filters-clear" />
            </View>
            <View style={s.flex}>
              <Button title={t('documents.filters.done')} block onPress={() => setSheet(false)} testID="tasks-filters-done" />
            </View>
          </View>
        }
      >
        <View style={styles.sheetBody}>
          <ChoiceChips<'' | TaskPriority>
            label={t('tasks.fields.priority')}
            value={priority}
            onChange={setPriority}
            testID="task-priority-filter"
            options={[{ value: '', label: t('tasks.filters.anyPriority') }, ...TASK_PRIORITIES.map((v) => ({ value: v, label: t(`practice.priority.${v}`) }))]}
          />
          <ChoiceChips<DueFilter>
            label={t('tasks.filters.due')}
            value={due}
            onChange={setDue}
            testID="task-due-filter"
            options={[
              { value: '', label: t('tasks.filters.anyDue') },
              { value: 'overdue', label: t('tasks.filters.overdue') },
              { value: 'today', label: t('tasks.filters.today') },
              { value: 'week', label: t('tasks.filters.week') },
              { value: 'upcoming', label: t('tasks.filters.upcoming') },
              { value: 'none', label: t('tasks.filters.none') },
            ]}
          />
        </View>
      </BottomSheet>
    </View>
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
