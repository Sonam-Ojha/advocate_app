/**
 * The figures at the top of the advocate dashboard (owner request 2026-12-16): total cases, hearings this week, clients
 * and open tasks, each opening its own screen. A figure whose module is not available shows a dash, never a made-up number.
 */
import { Link, type Href } from 'expo-router';
import { Briefcase, CalendarClock, ListChecks, Users, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { softTone, type Tone } from '@/components/ui/tones';
import { hearingRoutes } from '@/features/hearings/routes';
import { practiceRoutes } from '@/features/practice/routes';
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
  href: Href;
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
      href: practiceRoutes.cases,
    },
    {
      key: 'hearings',
      label: t('dashboard.stats.hearings'),
      value: hearings?.this_week ?? null,
      detail: hearings ? t('dashboard.stats.hearingsToday', { count: hearings.today }) : null,
      icon: CalendarClock,
      tone: 'warning',
      href: hearingRoutes.home(),
    },
    {
      key: 'clients',
      label: t('dashboard.stats.clients'),
      value: clients?.total ?? null,
      detail: clients ? t('dashboard.stats.clientsPortal', { count: clients.with_portal }) : null,
      icon: Users,
      tone: 'success',
      href: practiceRoutes.clients,
    },
    {
      key: 'tasks',
      label: t('dashboard.stats.tasks'),
      value: tasks?.open ?? null,
      detail: tasks ? t('dashboard.stats.tasksDueToday', { count: tasks.due_today }) : null,
      icon: ListChecks,
      tone: 'accent',
      href: hearingRoutes.home('tasks'),
    },
  ];

  return (
    <View style={styles.grid} testID="dashboard-stats">
      {stats.map((stat) => (
        <Link key={stat.key} href={stat.href} asChild>
          <Tile accessibilityRole="link" accessibilityLabel={`${stat.label}: ${stat.value ?? '—'}`} wide={wide} tone={stat.tone} testID={`stat-${stat.key}`}>
            <View style={[styles.blob, { backgroundColor: solidTone(stat.tone) }]} />
            <View style={[styles.blobSmall, { backgroundColor: solidTone(stat.tone) }]} />
            <View style={styles.topRow}>
              <Text style={[styles.value, { color: softTone[stat.tone].foreground }]} weight="bold">
                {stat.value ?? '—'}
              </Text>
              <View style={[styles.iconBox, { backgroundColor: solidTone(stat.tone) }]}>
                <stat.icon size={18} color={tokens.color.surface} />
              </View>
            </View>
            <Text variant="label" weight="semibold" numberOfLines={1}>
              {stat.label}
            </Text>
            {stat.detail ? (
              <Text variant="caption" style={{ color: softTone[stat.tone].foreground }} numberOfLines={1}>
                {stat.detail}
              </Text>
            ) : null}
          </Tile>
        </Link>
      ))}
    </View>
  );
}

/** The strong colour of a tone (icon box, decoration). */
export function solidTone(tone: Tone): string {
  const c = tokens.color;
  return { primary: c.primary, success: c.success, warning: c.warning, danger: c.danger, accent: c.accent, neutral: c.muted }[tone];
}

/** A soft-tinted pressable card; builds its own pressed style because `Link asChild` drops a style function on the web. */
function Tile({ wide, tone, style: _ignored, ...props }: PressableProps & { wide: boolean; tone: Tone }) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [styles.tile, wide ? styles.quarter : styles.half, { backgroundColor: softTone[tone].background }, pressed && styles.pressed]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
    tile: {
      gap: tokens.space.xxs + 2,
      padding: tokens.space.md,
      borderRadius: 20,
      overflow: 'hidden',
      boxShadow: tokens.shadow.card,
    },
    half: { flexBasis: '47%', flexGrow: 1 },
    quarter: { flexBasis: '22%', flexGrow: 1 },
    pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
    blob: { position: 'absolute', width: 96, height: 96, borderRadius: 48, top: -30, right: -30, opacity: 0.12 },
    blobSmall: { position: 'absolute', width: 40, height: 40, borderRadius: 20, bottom: -12, right: 28, opacity: 0.08 },
    iconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.xs },
    value: { fontSize: 30, lineHeight: 36, flexShrink: 1 },
  }),
);
