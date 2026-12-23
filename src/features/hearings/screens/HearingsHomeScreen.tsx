import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { CalendarDays, ListChecks } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/ui';
import { isIsoDate } from '@/lib/dates';

import { CalendarView } from './CalendarView';
import { TasksView } from './TasksView';

type Section = 'calendar' | 'tasks';

/** Advocate "Hearings" tab: the hearings calendar and the task list (`?view=tasks`, `?date=YYYY-MM-DD`). */
export function HearingsHomeScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ view?: string; date?: string }>();
  const requested: Section = params.view === 'tasks' ? 'tasks' : 'calendar';
  // A new `view` in the URL (e.g. "View all" on the dashboard) wins over the last choice.
  const [state, setState] = useState({ requested, section: requested });
  const section = state.requested === requested ? state.section : requested;
  const [refreshing, setRefreshing] = useState(false);

  const refresh = () => {
    setRefreshing(true);
    const key = ['practice', section === 'tasks' ? 'tasks' : 'hearings'];
    void queryClient.invalidateQueries({ queryKey: key }).finally(() => setRefreshing(false));
    if (section === 'calendar') void queryClient.invalidateQueries({ queryKey: ['practice', 'tasks'] });
  };

  return (
    <Screen testID="hearings-screen" refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('nav.hearings') }} />
      <SegmentedControl<Section>
        label={t('hearings.sections')}
        value={section}
        onChange={(next) => setState({ requested, section: next })}
        testID="hearings-sections"
        options={[
          { value: 'calendar', label: t('hearings.calendar.title'), icon: CalendarDays },
          { value: 'tasks', label: t('tasks.title'), icon: ListChecks },
        ]}
      />
      {section === 'calendar' ? (
        <CalendarView initialDate={params.date && isIsoDate(params.date) ? params.date : undefined} />
      ) : (
        <TasksView />
      )}
    </Screen>
  );
}
