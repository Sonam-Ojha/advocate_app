import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { CalendarDays, Gavel, ListChecks } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/ui';
import { CourtView } from '@/features/courts/screens/CourtView';
import { isIsoDate } from '@/lib/dates';

import { CalendarView } from './CalendarView';
import { TasksView } from './TasksView';

type Section = 'calendar' | 'tasks' | 'court';

/** Advocate "Hearings" tab: the hearings calendar, the task list and the court tracker (`?view=tasks|court`, `?date=YYYY-MM-DD`). */
export function HearingsHomeScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ view?: string; date?: string }>();
  const requested: Section = params.view === 'tasks' ? 'tasks' : params.view === 'court' ? 'court' : 'calendar';
  // A new `view` in the URL (e.g. "View all" on the dashboard) wins over the last choice.
  const [state, setState] = useState({ requested, section: requested });
  const section = state.requested === requested ? state.section : requested;
  const [refreshing, setRefreshing] = useState(false);

  const refresh = () => {
    setRefreshing(true);
    const key = section === 'court' ? ['practice', 'courts'] : ['practice', section === 'tasks' ? 'tasks' : 'hearings'];
    void queryClient.invalidateQueries({ queryKey: key }).finally(() => setRefreshing(false));
    if (section === 'court') void queryClient.invalidateQueries({ queryKey: ['courts'] });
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
          { value: 'court', label: t('courts.segment'), icon: Gavel },
        ]}
      />
      {section === 'calendar' ? (
        <CalendarView initialDate={params.date && isIsoDate(params.date) ? params.date : undefined} />
      ) : section === 'tasks' ? (
        <TasksView />
      ) : (
        <CourtView />
      )}
    </Screen>
  );
}
