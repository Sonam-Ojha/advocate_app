import { Link } from 'expo-router';
import { CalendarClock, CalendarPlus, ListChecks, ListPlus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice } from '@/components/ui';
import { QueryState, Section } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { HearingRow, HearingStatusBadge, RowList, TaskRow, hearingPlace, hearingWhen } from './components';
import { useCaseHearings, useMyCaseHearings, useTasks, useToggleTask } from './queries';
import { hearingRoutes, taskRoutes } from './routes';
import { themedStyles } from '@/theme/themedStyles';

/** Advocate case detail: hearing history (latest first) with the next hearing highlighted. */
export function CaseHearingsSection({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t } = useTranslation();
  const query = useCaseHearings(caseUuid);
  const items = query.data?.items ?? [];
  const next = items.find((item) => item.uuid === query.data?.next);

  return (
    <>
      {!readOnly ? (
        <Link href={hearingRoutes.newHearing({ case: caseUuid })} asChild>
          <Button title={t('hearings.schedule')} icon={CalendarPlus} testID="case-schedule-hearing" />
        </Link>
      ) : null}
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {next ? (
        <Card style={styles.next} testID="case-next-hearing">
          <View style={styles.inset}>
            <Badge tone="primary" icon={CalendarClock} label={t('hearings.case.next')} />
          </View>
          <RowList>
            <HearingRow hearing={next} showCase={false} first />
          </RowList>
        </Card>
      ) : null}
      {query.data ? (
        items.length === 0 ? (
          <Card>
            <EmptyState icon={CalendarClock} title={t('hearings.case.emptyTitle')} description={readOnly ? undefined : t('hearings.case.emptyDescription')} />
          </Card>
        ) : (
          <Section title={t('hearings.case.history')} description={t('hearings.case.historyHint')} testID="case-hearings">
            <View style={styles.bleed}>
              <RowList>
                {items.map((hearing, index) => (
                  <HearingRow key={hearing.uuid} hearing={hearing} showCase={false} first={index === 0} />
                ))}
              </RowList>
            </View>
          </Section>
        )
      ) : null}
    </>
  );
}

/** Advocate case detail: open tasks of the case. */
export function CaseTasksSection({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t } = useTranslation();
  const query = useTasks({ case: caseUuid, status: 'all', per_page: 50 });
  const toggle = useToggleTask();
  const items = query.data?.items ?? [];

  return (
    <>
      {!readOnly ? (
        <Link href={taskRoutes.newTask({ case: caseUuid })} asChild>
          <Button title={t('tasks.add')} icon={ListPlus} testID="case-add-task" />
        </Link>
      ) : null}
      {toggle.isError ? <Notice tone="danger" message={t('practice.saveError')} /> : null}
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {query.data ? (
        items.length === 0 ? (
          <Card>
            <EmptyState icon={ListChecks} title={t('tasks.case.emptyTitle')} description={readOnly ? undefined : t('tasks.case.emptyDescription')} />
          </Card>
        ) : (
          <Card padding="none" testID="case-tasks">
            <RowList label={t('tasks.title')}>
              {items.map((task, index) => (
                <TaskRow
                  key={task.uuid}
                  task={task}
                  first={index === 0}
                  showCase={false}
                  pending={toggle.isPending && toggle.variables?.uuid === task.uuid}
                  onToggle={readOnly ? undefined : (done) => toggle.mutate({ uuid: task.uuid, done })}
                />
              ))}
            </RowList>
          </Card>
        )
      ) : null}
    </>
  );
}

/** Client case detail: the hearing history (no preparation notes, no links to advocate screens). */
export function ClientCaseHearings({ caseUuid }: { caseUuid: string }) {
  const { t, i18n } = useTranslation();
  const query = useMyCaseHearings(caseUuid);
  const items = query.data?.items ?? [];
  return (
    <Section title={t('hearings.client.title')} description={t('hearings.client.description')} testID="client-hearings">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? <Text variant="small">{t('hearings.client.empty')}</Text> : null}
      {items.map((hearing, index) => {
        const upcoming = hearing.status === 'scheduled';
        return (
          <View key={hearing.uuid} style={[styles.clientItem, index > 0 && styles.divider, upcoming && styles.upcoming]} testID={`client-hearing-${hearing.uuid}`}>
            <Text weight="semibold" tone={upcoming ? 'primary' : 'default'}>
              {hearingWhen(hearing, i18n.language)}
            </Text>
            {[hearingPlace(hearing), hearing.judge_name, hearing.purpose].some(Boolean) ? (
              <Text variant="small">{[hearingPlace(hearing), hearing.judge_name, hearing.purpose].filter(Boolean).join(' · ')}</Text>
            ) : null}
            <HearingStatusBadge status={hearing.status} />
            {hearing.outcome ? <Text variant="small">{t('hearings.client.outcome', { outcome: hearing.outcome })}</Text> : null}
            {hearing.adjournment_reason ? <Text variant="small">{t('hearings.client.reason', { reason: hearing.adjournment_reason })}</Text> : null}
          </View>
        );
      })}
    </Section>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  next: { borderColor: tokens.color.primary, gap: tokens.space.sm, paddingBottom: 0, paddingHorizontal: 0 },
  inset: { paddingHorizontal: tokens.space.md },
  bleed: { marginHorizontal: -tokens.space.lg },
  clientItem: { gap: tokens.space.xxs, paddingVertical: tokens.space.sm, paddingHorizontal: tokens.space.sm, borderRadius: tokens.radius.control },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  upcoming: { backgroundColor: tokens.color.primarySoft },
}));
