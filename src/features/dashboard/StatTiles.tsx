/**
 * The figures at the top of the advocate dashboard (owner request 2026-12-16): total cases, hearings this week, clients
 * and open tasks. Plain cards, not links, with the icon to the right of the figure (owner request 2026-12-22). A figure
 * whose module is not available shows a dash, never a made-up number.
 */
import { Briefcase, CalendarClock, ListChecks, Users, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { softTone, type Tone } from '@/components/ui/tones';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import type { AdvocateDashboardData, Widget } from './types';

interface Stat {
  key: string;
  label: string;
  value: number | null;
  detail: string | null;
  icon: LucideIcon;
  tone: Tone;
}

const ready = <T,>(widget: Widget<T> | undefined): T | null => (widget && widget.status === 'ready' ? widget.data : null);

export function StatTiles({ data, wide }: { data: AdvocateDashboardData; wide: boolean }) {
  const { t } = useTranslation();
  const cases = ready(data.widgets.cases);
  const hearings = ready(data.widgets.hearings);
  const clients = ready(data.widgets.clients);
  const tasks = ready(data.widgets.tasks);

  const stats: Stat[] = [
    {
      key: 'cases',
      label: t('dashboard.stats.cases'),
      value: cases?.total ?? null,
      detail: cases ? t('dashboard.stats.casesActive', { count: cases.active }) : null,
      icon: Briefcase,
      tone: 'primary',
    },
    {
      key: 'hearings',
      label: t('dashboard.stats.hearings'),
      value: hearings?.this_week ?? null,
      detail: hearings ? t('dashboard.stats.hearingsToday', { count: hearings.today }) : null,
      icon: CalendarClock,
      tone: 'warning',
    },
    {
      key: 'clients',
      label: t('dashboard.stats.clients'),
      value: clients?.total ?? null,
      detail: clients ? t('dashboard.stats.clientsPortal', { count: clients.with_portal }) : null,
      icon: Users,
      tone: 'success',
    },
    {
      key: 'tasks',
      label: t('dashboard.stats.tasks'),
      value: tasks?.open ?? null,
      detail: tasks ? t('dashboard.stats.tasksDueToday', { count: tasks.due_today }) : null,
      icon: ListChecks,
      tone: 'accent',
    },
  ];

  return (
    <View style={styles.grid} testID="dashboard-stats">
      {stats.map((stat) => (
        <View key={stat.key} accessible accessibilityLabel={`${stat.label}: ${stat.value ?? '—'}`} style={[styles.tile, wide ? styles.quarter : styles.half]} testID={`stat-${stat.key}`}>
          <View style={styles.top}>
            <Text style={styles.value} weight="bold">
              {stat.value ?? '—'}
            </Text>
            <View style={[styles.iconBox, { backgroundColor: softTone[stat.tone].background }]}>
              <stat.icon size={16} color={softTone[stat.tone].foreground} />
            </View>
          </View>
          <Text variant="small" tone="muted" numberOfLines={1}>
            {stat.label}
          </Text>
          {stat.detail ? (
            <Text variant="caption" weight="semibold" style={{ color: softTone[stat.tone].foreground }} numberOfLines={1}>
              {stat.detail}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** The strong colour of a tone (icon box, decoration). */
export function solidTone(tone: Tone): string {
  const c = tokens.color;
  return { primary: c.primary, success: c.success, warning: c.warning, danger: c.danger, accent: c.accent, neutral: c.muted }[tone];
}

const styles = themedStyles(() =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
    tile: {
      gap: 0,
      paddingHorizontal: tokens.space.md - 2,
      paddingVertical: tokens.space.sm + 2,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surface,
      boxShadow: tokens.shadow.card,
    },
    half: { flexBasis: '47%', flexGrow: 1 },
    quarter: { flexBasis: '22%', flexGrow: 1 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
    iconBox: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    value: { flexShrink: 1, fontSize: 24, lineHeight: 30, color: tokens.color.foreground },
  }),
);
