import { Link } from 'expo-router';
import { Check, ChevronRight, Clock, Plus, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Badge, TextField, type Tone } from '@/components/ui';
import { PriorityBadge } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { useCases } from '@/features/practice/queries';
import { formatDay, formatDayWithWeekday, formatTime } from '@/lib/dates';
import { tokens } from '@/theme/tokens';

import { hearingRoutes, taskRoutes } from './routes';
import type { Hearing, HearingStatus, ReminderStatus, Task, TaskStatus } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

const HEARING_TONE: Record<HearingStatus, Tone> = {
  scheduled: 'primary',
  held: 'success',
  adjourned: 'warning',
  cancelled: 'neutral',
};
const TASK_STATUS_TONE: Record<TaskStatus, Tone> = {
  open: 'neutral',
  in_progress: 'primary',
  completed: 'success',
};
const REMINDER_TONE: Record<ReminderStatus, Tone> = {
  pending: 'neutral',
  queued: 'primary',
  sent: 'success',
  skipped: 'neutral',
  cancelled: 'neutral',
  failed: 'danger',
};
const DELIVERY_TONE: Record<string, Tone> = {
  pending: 'neutral',
  sent: 'success',
  logged: 'accent',
  delivered: 'success',
  failed: 'danger',
  skipped: 'warning',
};

export function HearingStatusBadge({ status }: { status: HearingStatus }) {
  const { t } = useTranslation();
  return <Badge tone={HEARING_TONE[status]} label={t(`hearings.status.${status}`)} testID="hearing-status" />;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useTranslation();
  return <Badge tone={TASK_STATUS_TONE[status]} label={t(`tasks.status.${status}`)} />;
}

export function ReminderStatusBadge({ status }: { status: ReminderStatus }) {
  const { t } = useTranslation();
  return <Badge tone={REMINDER_TONE[status]} label={t(`hearings.reminders.status.${status}`)} />;
}

/** Delivery status on one channel; `logged` is the development adapter (nothing was sent). */
export function DeliveryStatusBadge({ status, testID }: { status: string; testID?: string }) {
  const { t } = useTranslation();
  return (
    <Badge
      tone={DELIVERY_TONE[status] ?? 'neutral'}
      label={t(`notifications.deliveryStatus.${status}`, {
        defaultValue: status,
      })}
      testID={testID}
    />
  );
}

/** "Sun, 20 Dec 2026 · 10:30 am" for a hearing. */
export function hearingWhen(hearing: Pick<Hearing, 'hearing_date' | 'hearing_time'>, language: string | undefined): string {
  return [formatDayWithWeekday(hearing.hearing_date, language), formatTime(hearing.hearing_time, language)].filter(Boolean).join(' · ');
}

/** "District Court · Court 4" */
export function hearingPlace(hearing: Pick<Hearing, 'court_name' | 'courtroom'>): string {
  return [hearing.court_name, hearing.courtroom].filter(Boolean).join(' · ');
}

/** "Due 20 Dec · 5:00 pm", or "No due date". */
export function taskDue(task: Pick<Task, 'due_date' | 'due_time'>, t: TFunction, language: string | undefined): string {
  if (!task.due_date) return t('tasks.noDueDate');
  const when = [
    formatDay(task.due_date, language, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    formatTime(task.due_time, language),
  ]
    .filter(Boolean)
    .join(' · ');
  return t('tasks.dueOn', { date: when });
}

/** Pressable child for `Link asChild` that builds its own style (the web drops style functions). */
function RowLink({ style: _linkStyle, first, ...props }: PressableProps & { first?: boolean }) {
  return <Pressable accessibilityRole="link" {...props} style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]} />;
}

/** One hearing in an agenda or a list, linking to its detail. */
export function HearingRow({
  hearing,
  first,
  showCase = true,
  showDate = false,
}: {
  hearing: Hearing;
  first?: boolean;
  showCase?: boolean;
  showDate?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const time = formatTime(hearing.hearing_time, i18n.language);
  const title = showCase && hearing.case ? hearing.case.title : t('hearings.hearingOn', { date: hearingWhen(hearing, i18n.language) });
  return (
    <Link href={hearingRoutes.hearing(hearing.uuid)} asChild>
      <RowLink first={first} accessibilityLabel={`${title}, ${hearingWhen(hearing, i18n.language)}`} testID={`hearing-row-${hearing.uuid}`}>
        <View style={styles.time}>
          <Text variant="label" weight="semibold" tone="primary">
            {time || t('hearings.noTime')}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text weight="semibold" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" numberOfLines={2}>
            {[showDate ? hearingWhen(hearing, i18n.language) : null, showCase ? hearing.case?.case_number : null, hearingPlace(hearing), hearing.purpose]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <HearingStatusBadge status={hearing.status} />
        </View>
        <ChevronRight size={18} color={c.muted} />
      </RowLink>
    </Link>
  );
}

/**
 * One task: a check box that completes / reopens it and the rest of the row
 * opening the edit form. Overdue deadlines are in the danger colour with a badge.
 */
export function TaskRow({
  task,
  first,
  onToggle,
  pending,
  showCase = true,
}: {
  task: Task;
  first?: boolean;
  onToggle?: (done: boolean) => void;
  pending?: boolean;
  showCase?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const done = task.status === 'completed';
  return (
    <View style={[styles.taskRow, !first && styles.divider]} testID={`task-row-${task.uuid}`}>
      {onToggle ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={done ? t('tasks.reopenLabel', { title: task.title }) : t('tasks.completeLabel', { title: task.title })}
          accessibilityState={{ checked: done, disabled: Boolean(pending) }}
          aria-checked={done}
          disabled={pending}
          onPress={() => onToggle(!done)}
          hitSlop={tokens.space.xs}
          style={styles.checkTarget}
          testID={`task-toggle-${task.uuid}`}
        >
          <View style={[styles.check, done && styles.checkDone]}>{done ? <Check size={16} color={c.primaryForeground} /> : null}</View>
        </Pressable>
      ) : null}
      <Link href={taskRoutes.task(task.uuid)} asChild>
        <TaskLink accessibilityLabel={task.title}>
          <View style={styles.flex}>
            <Text weight="semibold" numberOfLines={2} style={done ? styles.doneText : undefined}>
              {task.title}
            </Text>
            <Text variant="caption" tone={task.overdue ? 'danger' : 'muted'} numberOfLines={1}>
              {[taskDue(task, t, i18n.language), showCase ? task.case?.title : null, task.assignee?.name].filter(Boolean).join(' · ')}
            </Text>
            <View style={styles.badges}>
              <PriorityBadge priority={task.priority} />
              {task.status !== 'open' ? <TaskStatusBadge status={task.status} /> : null}
              {task.overdue ? <Badge tone="danger" icon={Clock} label={t('tasks.overdue')} testID="task-overdue" /> : null}
            </View>
          </View>
          <ChevronRight size={18} color={c.muted} />
        </TaskLink>
      </Link>
    </View>
  );
}

function TaskLink({ style: _linkStyle, ...props }: PressableProps) {
  return <Pressable accessibilityRole="link" {...props} style={({ pressed }) => [styles.taskLink, pressed && styles.pressed]} />;
}

/** Plain list card body; children are rows that draw their own dividers. */
export function RowList({ children, label, testID }: { children: ReactNode; label?: string; testID?: string }) {
  return (
    <View style={styles.list} accessibilityLabel={label} testID={testID}>
      {children}
    </View>
  );
}

export type PickedCase = {
  uuid: string;
  title: string;
  case_number: string | null;
};

/** Search the advocate's active cases and pick one (hearing and task forms). */
export function CasePicker({
  label,
  value,
  onChange,
  error,
  hint,
  locked,
  optional,
}: {
  label: string;
  value: PickedCase | null;
  onChange: (next: PickedCase | null) => void;
  error?: string;
  hint?: string;
  /** The case cannot be changed (editing an existing hearing). */
  locked?: boolean;
  optional?: boolean;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 250);
  const results = useCases({ q, state: 'active', sort: 'hearing', per_page: 6 }, !value);

  if (value) {
    return (
      <View style={styles.field}>
        <Text variant="label">{label}</Text>
        <View style={styles.picked} testID="picked-case">
          <View style={styles.flex}>
            <Text weight="semibold" tone="primary">
              {value.title}
            </Text>
            {value.case_number ? <Text variant="small">{value.case_number}</Text> : null}
          </View>
          {!locked ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('hearings.form.changeCase', {
                title: value.title,
              })}
              hitSlop={tokens.space.sm}
              onPress={() => onChange(null)}
            >
              <X size={18} color={c.primary} />
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <Text variant="small" tone="danger">
            {error}
          </Text>
        ) : hint ? (
          <Text variant="small">{hint}</Text>
        ) : null}
      </View>
    );
  }

  const items = results.data?.items ?? [];
  return (
    <View style={styles.field}>
      <TextField
        label={label}
        placeholder={t('practice.cases.searchPlaceholder')}
        value={search}
        onChangeText={setSearch}
        error={error}
        hint={hint ?? (optional ? t('tasks.form.caseOptional') : undefined)}
        autoCorrect={false}
      />
      {items.length === 0 && q.trim() === '' && !results.isFetching ? null : (
        <View style={styles.results} accessibilityLabel={t('hearings.form.caseResults')} testID="case-results">
          {items.length === 0 ? (
            <Text variant="small" style={styles.result}>
              {results.isFetching ? t('practice.loading') : t('hearings.form.noCaseResults')}
            </Text>
          ) : (
            items.map((item, index) => (
              <Pressable
                key={item.uuid}
                accessibilityRole="button"
                accessibilityLabel={t('hearings.form.chooseCase', {
                  title: item.title,
                })}
                onPress={() =>
                  onChange({
                    uuid: item.uuid,
                    title: item.title,
                    case_number: item.case_number,
                  })
                }
                style={({ pressed }) => [styles.result, index > 0 && styles.divider, pressed && styles.pressed]}
              >
                <View style={styles.flex}>
                  <Text weight="medium">{item.title}</Text>
                  <Text variant="small">{[item.case_number, item.court_name].filter(Boolean).join(' · ')}</Text>
                </View>
                <Plus size={18} color={c.primary} />
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  );
}

export const hearingStyles = themedStyles(() =>
  StyleSheet.create({
    listCard: { paddingVertical: tokens.space.xs },
  }),
);

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1, gap: tokens.space.xxs },
    field: { gap: tokens.space.xs + 2 },
    list: {},
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      paddingHorizontal: tokens.space.md,
      paddingVertical: tokens.space.sm + 4,
      minHeight: tokens.layout.touchTarget + 12,
    },
    divider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    pressed: { backgroundColor: c.primarySoft },
    time: { minWidth: 64 },
    taskRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: tokens.space.xs,
    },
    taskLink: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      paddingRight: tokens.space.md,
      paddingLeft: tokens.space.xs,
      paddingVertical: tokens.space.sm + 4,
      minHeight: tokens.layout.touchTarget + 12,
    },
    checkTarget: {
      width: tokens.layout.touchTarget,
      height: tokens.layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    check: {
      width: 22,
      height: 22,
      borderRadius: tokens.radius.sm,
      borderWidth: 2,
      borderColor: c.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    checkDone: { backgroundColor: c.success, borderColor: c.success },
    doneText: { textDecorationLine: 'line-through', color: c.muted },
    badges: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: tokens.space.xs + 2,
      marginTop: tokens.space.xxs,
    },
    picked: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      padding: tokens.space.sm + 4,
      borderRadius: tokens.radius.control,
      backgroundColor: c.primarySoft,
    },
    results: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: tokens.radius.control,
      overflow: 'hidden',
    },
    result: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      paddingHorizontal: tokens.space.sm + 4,
      paddingVertical: tokens.space.sm + 2,
    },
  }),
);
