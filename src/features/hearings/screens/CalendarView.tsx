import { Link } from 'expo-router';
import { CalendarPlus, ChevronLeft, ChevronRight, ListPlus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCurrentPractice } from '@/features/chambers/queries';

import { Text } from '@/components/Text';
import { Badge, Button, Card, SegmentedControl } from '@/components/ui';
import { QueryState, practiceStyles as s } from '@/features/practice/components';
import { todayIso } from '@/features/practice/format';
import { addDays, addMonths, daysBetween, formatDay, monthGrid, startOfWeek, weekdayNames } from '@/lib/dates';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { HearingRow, TaskRow } from '../components';
import { useHearingCalendar, useTaskCalendar, useToggleTask } from '../queries';
import { hearingRoutes, taskRoutes } from '../routes';
import type { Hearing, Task } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export type CalendarMode = 'day' | 'week' | 'month';

/** The dates a view shows (and asks the API for). */
export function calendarRange(mode: CalendarMode, anchor: string): { from: string; to: string } {
  if (mode === 'day') return { from: anchor, to: anchor };
  if (mode === 'week') {
    const from = startOfWeek(anchor);
    return { from, to: addDays(from, 6) };
  }
  const weeks = monthGrid(anchor);
  return { from: weeks[0][0], to: weeks[weeks.length - 1][6] };
}

/** Moves the anchor one day, week or month back (-1) or forward (+1). */
export function stepAnchor(mode: CalendarMode, anchor: string, direction: 1 | -1): string {
  if (mode === 'day') return addDays(anchor, direction);
  if (mode === 'week') return addDays(anchor, 7 * direction);
  return addMonths(anchor, direction);
}

type DayItems = { hearings: Hearing[]; tasks: Task[] };

/**
 * Hearings calendar (Day / Week / Month) with task deadlines. On tablets the
 * month grid and the selected day's agenda sit side by side.
 */
export function CalendarView({ initialDate }: { initialDate?: string }) {
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const layout = useDeviceLayout();
  const today = todayIso();
  const [mode, setMode] = useState<CalendarMode>('month');
  const [anchor, setAnchor] = useState(initialDate ?? today);
  const { from, to } = calendarRange(mode, anchor);
  const hearings = useHearingCalendar(from, to);
  const tasks = useTaskCalendar(from, to);
  const toggle = useToggleTask();

  const byDay = useMemo(() => {
    const map = new Map<string, DayItems>();
    const get = (day: string) => {
      let entry = map.get(day);
      if (!entry) map.set(day, (entry = { hearings: [], tasks: [] }));
      return entry;
    };
    for (const hearing of hearings.data?.items ?? []) get(hearing.hearing_date).hearings.push(hearing);
    for (const task of tasks.data?.items ?? []) if (task.due_date) get(task.due_date).tasks.push(task);
    return map;
  }, [hearings.data, tasks.data]);
  const itemsOn = (day: string): DayItems => byDay.get(day) ?? { hearings: [], tasks: [] };

  const title =
    mode === 'month'
      ? formatDay(anchor, i18n.language, { month: 'long', year: 'numeric' })
      : mode === 'week'
        ? `${formatDay(from, i18n.language, { day: 'numeric', month: 'short' })} – ${formatDay(to, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })}`
        : formatDay(anchor, i18n.language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const agenda = (day: string) => (
    <Agenda day={day} items={itemsOn(day)} onToggle={(uuid, done) => toggle.mutate({ uuid, done })} pendingTask={toggle.isPending ? toggle.variables?.uuid : undefined} />
  );

  return (
    <View style={styles.view} testID="hearings-calendar">
      <SegmentedControl<CalendarMode>
        label={t('hearings.calendar.viewLabel')}
        value={mode}
        onChange={setMode}
        testID="calendar-mode"
        options={[
          { value: 'day', label: t('hearings.calendar.day') },
          { value: 'week', label: t('hearings.calendar.week') },
          { value: 'month', label: t('hearings.calendar.month') },
        ]}
      />
      <View style={styles.toolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('hearings.calendar.previous')}
          onPress={() => setAnchor((current) => stepAnchor(mode, current, -1))}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
          testID="calendar-previous"
        >
          <ChevronLeft size={20} color={c.primary} />
        </Pressable>
        <Text variant="heading" style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite" testID="calendar-title">
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('hearings.calendar.next')}
          onPress={() => setAnchor((current) => stepAnchor(mode, current, 1))}
          style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
          testID="calendar-next"
        >
          <ChevronRight size={20} color={c.primary} />
        </Pressable>
      </View>
      <View style={s.wrapRow}>
        <Button title={t('hearings.calendar.today')} variant="secondary" size="sm" disabled={anchor === today} onPress={() => setAnchor(today)} testID="calendar-today" />
        {can('hearings.manage') ? (
          <Link href={hearingRoutes.newHearing({ date: anchor >= today ? anchor : undefined })} asChild>
            <Button title={t('hearings.schedule')} size="sm" icon={CalendarPlus} testID="schedule-hearing" />
          </Link>
        ) : null}
        <Link href={taskRoutes.newTask({ date: anchor >= today ? anchor : undefined })} asChild>
          <Button title={t('tasks.add')} variant="secondary" size="sm" icon={ListPlus} />
        </Link>
      </View>

      {hearings.isError || tasks.isError ? (
        <QueryState
          isPending={false}
          isError
          error={hearings.error ?? tasks.error}
          onRetry={() => {
            void hearings.refetch();
            void tasks.refetch();
          }}
        />
      ) : null}
      {!hearings.data && !hearings.isError ? <QueryState isPending isError={false} onRetry={() => undefined} /> : null}

      {mode === 'month' ? (
        <View style={[styles.split, layout.columns > 1 && styles.splitWide]}>
          <Card style={layout.columns > 1 ? styles.gridWide : undefined}>
            <MonthGrid anchor={anchor} today={today} selected={anchor} itemsOn={itemsOn} onSelect={setAnchor} />
            <View style={s.wrapRow}>
              <Legend color={c.primary} label={t('hearings.calendar.legendHearing')} />
              <Legend color={c.warning} label={t('hearings.calendar.legendTask')} />
            </View>
          </Card>
          <View style={layout.columns > 1 ? styles.agendaWide : undefined}>{agenda(anchor)}</View>
        </View>
      ) : null}
      {mode === 'week' ? <View style={styles.view}>{daysBetween(from, to).map((day) => <View key={day}>{agenda(day)}</View>)}</View> : null}
      {mode === 'day' ? agenda(anchor) : null}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legend}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="caption">{label}</Text>
    </View>
  );
}

function MonthGrid({
  anchor,
  today,
  selected,
  itemsOn,
  onSelect,
}: {
  anchor: string;
  today: string;
  selected: string;
  itemsOn: (day: string) => DayItems;
  onSelect: (day: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const month = anchor.slice(0, 7);
  const names = weekdayNames(i18n.language);
  return (
    <View accessibilityLabel={formatDay(anchor, i18n.language, { month: 'long', year: 'numeric' })} testID="month-grid">
      <View style={styles.week}>
        {names.map((name) => (
          <Text key={name} variant="caption" style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      {monthGrid(anchor).map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((day) => {
            const items = itemsOn(day);
            const isSelected = day === selected;
            const outside = day.slice(0, 7) !== month;
            const summary = [
              items.hearings.length ? t('hearings.calendar.hearingCount', { count: items.hearings.length }) : null,
              items.tasks.length ? t('hearings.calendar.taskCount', { count: items.tasks.length }) : null,
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityLabel={[formatDay(day, i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }), day === today ? t('hearings.calendar.today') : null, summary]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityState={{ selected: isSelected }}
                onPress={() => onSelect(day)}
                style={[styles.cell, day === today && styles.cellToday, isSelected && styles.cellSelected]}
                testID={`day-${day}`}
              >
                <Text variant="label" weight={isSelected || day === today ? 'semibold' : 'regular'} tone={isSelected ? 'inverse' : outside ? 'muted' : 'default'}>
                  {Number(day.slice(8, 10))}
                </Text>
                <View style={styles.dots}>
                  {items.hearings.length ? <View style={[styles.dot, { backgroundColor: isSelected ? c.primaryForeground : c.primary }]} /> : null}
                  {items.tasks.length ? <View style={[styles.dot, { backgroundColor: c.warning }]} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** One day's hearings and task deadlines. */
function Agenda({ day, items, onToggle, pendingTask }: { day: string; items: DayItems; onToggle: (uuid: string, done: boolean) => void; pendingTask?: string }) {
  const { t, i18n } = useTranslation();
  const today = todayIso();
  const empty = items.hearings.length === 0 && items.tasks.length === 0;
  return (
    <Card padding="none" testID={`agenda-${day}`}>
      <View style={styles.agendaHeader}>
        <Text variant="label" weight="semibold" accessibilityRole="header" style={s.flex}>
          {formatDay(day, i18n.language, { weekday: 'long', day: 'numeric', month: 'long' })}
        </Text>
        {day === today ? <Badge tone="primary" label={t('hearings.calendar.today')} /> : null}
      </View>
      {empty ? (
        <Text variant="small" style={styles.agendaEmpty}>
          {t('hearings.calendar.nothing')}
        </Text>
      ) : (
        <View>
          {items.hearings.map((hearing, index) => (
            <HearingRow key={hearing.uuid} hearing={hearing} first={index === 0} />
          ))}
          {items.tasks.map((task, index) => (
            <TaskRow
              key={task.uuid}
              task={task}
              first={index === 0 && items.hearings.length === 0}
              onToggle={(done) => onToggle(task.uuid, done)}
              pending={pendingTask === task.uuid}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  view: { gap: tokens.space.md },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  title: { flex: 1, textAlign: 'center' },
  iconButton: {
    width: tokens.layout.touchTarget,
    height: tokens.layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  iconPressed: { backgroundColor: c.primarySoft },
  split: { gap: tokens.space.md },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  gridWide: { flex: 1.3, minWidth: 0 },
  agendaWide: { flex: 1, minWidth: 0 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: tokens.space.xs },
  cell: {
    flex: 1,
    minHeight: tokens.layout.touchTarget + 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space.xxs,
    margin: 1,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cellToday: { borderColor: c.primary },
  cellSelected: { backgroundColor: c.primary, borderColor: c.primary },
  dots: { flexDirection: 'row', gap: 3, minHeight: 6 },
  dot: { width: 6, height: 6, borderRadius: tokens.radius.pill },
  legend: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  agendaEmpty: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm + 4 },
}));
