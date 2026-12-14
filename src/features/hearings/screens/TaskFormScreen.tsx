import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Save, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, DateField, Notice, TextField, TimeField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, ConfirmAction, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { useCase } from '@/features/practice/queries';
import { isIsoDate } from '@/lib/dates';

import { CasePicker, type PickedCase } from '../components';
import { useDeleteTask, usePracticeMembers, useSaveTask, useTask } from '../queries';
import { taskRoutes } from '../routes';
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskInput, type TaskPriority, type TaskStatus } from '../types';

const blank = (value: string) => (value.trim() === '' ? null : value.trim());

/** New task (/advocate/hearings/tasks/new[?case=&date=]) or edit / delete one (/advocate/hearings/tasks/:uuid). */
export function TaskFormScreen({ mode }: { mode: 'create' | 'edit' }) {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ uuid?: string; case?: string; date?: string }>();
  const existing = useTask(mode === 'edit' ? (params.uuid ?? '') : '');
  const preselected = mode === 'create' ? (params.case ?? '') : '';
  const caseQuery = useCase(preselected);
  const title = mode === 'edit' ? t('tasks.form.editTitle') : t('tasks.form.newTitle');

  if ((mode === 'edit' && !existing.data) || (preselected && !caseQuery.data && !caseQuery.isError)) {
    const query = mode === 'edit' ? existing : caseQuery;
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="form" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }
  const record = caseQuery.data?.case;
  const initialCase: PickedCase | null = existing.data?.task.case ?? (record && !record.archived ? { uuid: record.uuid, title: record.title, case_number: record.case_number } : null);
  return (
    <TaskForm
      title={title}
      task={existing.data?.task}
      initialCase={initialCase}
      initialDate={mode === 'create' && params.date && isIsoDate(params.date) ? params.date : ''}
    />
  );
}

function TaskForm({ title, task, initialCase, initialDate }: { title: string; task?: Task; initialCase: PickedCase | null; initialDate: string }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const members = usePracticeMembers();
  const save = useSaveTask(task?.uuid);
  const remove = useDeleteTask();
  const [values, setValues] = useState({
    title: task?.title ?? '',
    description: task?.description ?? '',
    dueDate: task?.due_date ?? initialDate,
    dueTime: task?.due_time ?? '',
  });
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'normal');
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'open');
  const [picked, setPicked] = useState<PickedCase | null>(initialCase);
  // '' = the API default (the person creating the task).
  const [assignee, setAssignee] = useState(task?.assignee?.uuid ?? '');
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...fieldErrors(save.error), ...localErrors };
  const message = formError(save.error ?? remove.error, t('practice.saveError'), t('auth.networkError'));
  const set = (key: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));

  // Back to the screen that opened the form when it is in this stack; otherwise to the task list.
  const leave = () => ((navigation.getState()?.routes.length ?? 0) > 1 ? router.back() : router.replace(taskRoutes.tasks));

  const submit = () => {
    const problems: Record<string, string> = {};
    if (values.title.trim().length < 3) problems.title = t('tasks.form.titleRequired');
    setLocalErrors(problems);
    if (Object.keys(problems).length > 0) return;
    const input: TaskInput = {
      title: values.title.trim(),
      description: blank(values.description),
      priority,
      due_date: values.dueDate || null,
      due_time: values.dueDate ? values.dueTime || null : null,
      case_id: picked?.uuid ?? null,
      assigned_to: assignee || null,
    };
    if (task) input.status = status;
    save.mutate(input, { onSuccess: leave });
  };

  const memberItems = members.data?.items ?? [];
  return (
    <Screen testID="task-form">
      <Stack.Screen options={{ title }} />
      {message ? <Notice tone="danger" message={message} /> : null}

      <Section title={t('tasks.form.sectionTask')}>
        <TextField label={t('tasks.fields.title')} placeholder={t('tasks.form.titlePlaceholder')} value={values.title} onChangeText={set('title')} error={errors.title} />
        <TextField
          label={t('tasks.fields.description')}
          value={values.description}
          onChangeText={set('description')}
          error={errors.description}
          multiline
          style={s.multiline}
        />
        <ChoiceChips<TaskPriority>
          label={t('tasks.fields.priority')}
          value={priority}
          onChange={setPriority}
          error={errors.priority}
          testID="task-priority"
          options={TASK_PRIORITIES.map((v) => ({ value: v, label: t(`practice.priority.${v}`) }))}
        />
        {task ? (
          <ChoiceChips<TaskStatus>
            label={t('tasks.fields.status')}
            value={status}
            onChange={setStatus}
            error={errors.status}
            testID="task-status"
            options={TASK_STATUSES.map((v) => ({ value: v, label: t(`tasks.status.${v}`) }))}
          />
        ) : null}
      </Section>

      <Section title={t('tasks.form.sectionDue')} description={t('tasks.form.dueHint')}>
        <DateField label={t('tasks.fields.dueDate')} value={values.dueDate} onChange={set('dueDate')} error={errors.due_date} optional testID="task-due-date" />
        <TimeField
          label={t('tasks.fields.dueTime')}
          value={values.dueDate ? values.dueTime : ''}
          onChange={set('dueTime')}
          error={errors.due_time}
          hint={values.dueDate ? undefined : t('tasks.form.timeNeedsDate')}
          disabled={!values.dueDate}
          optional
          testID="task-due-time"
        />
      </Section>

      <Section title={t('tasks.form.sectionLinks')}>
        <CasePicker label={t('tasks.fields.case')} value={picked} onChange={setPicked} error={errors.case_id} optional />
        {memberItems.length > 0 ? (
          <ChoiceChips<string>
            label={t('tasks.fields.assignee')}
            hint={memberItems.length === 1 ? t('tasks.form.assigneeSelfOnly') : undefined}
            value={assignee || (task ? '' : (memberItems.find((m) => m.me)?.uuid ?? ''))}
            onChange={setAssignee}
            error={errors.assigned_to}
            testID="task-assignee"
            options={memberItems.map((member) => ({ value: member.uuid, label: member.me ? t('tasks.form.me', { name: member.name }) : member.name }))}
          />
        ) : (
          <QueryState isPending={members.isPending} isError={members.isError} error={members.error} retrying={members.isFetching} skeleton="form" onRetry={() => void members.refetch()} />
        )}
      </Section>

      <Button title={task ? t('practice.saveChanges') : t('tasks.form.create')} icon={Save} block loading={save.isPending} onPress={submit} testID="submit-task" />

      {task ? (
        <View style={s.gap}>
          <Text variant="caption">
            {[
              task.created_by ? t('tasks.form.createdBy', { name: task.created_by.name }) : null,
              task.completed_at ? t('tasks.form.completedAt', { date: formatDateTime(task.completed_at, i18n.language) }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <ConfirmAction
            label={t('practice.delete')}
            question={t('tasks.form.deleteConfirm')}
            confirmLabel={t('practice.delete')}
            icon={Trash2}
            variant="danger"
            pending={remove.isPending}
            onConfirm={() => remove.mutate(task.uuid, { onSuccess: leave })}
          />
        </View>
      ) : null}
    </Screen>
  );
}
