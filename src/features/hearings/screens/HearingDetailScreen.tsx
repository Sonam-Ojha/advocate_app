import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { ArrowRight, BellRing, Briefcase, Pencil } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCurrentPractice } from '@/features/chambers/queries';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { practiceRoutes } from '@/features/practice/routes';
import { formatDay } from '@/lib/dates';
import { tokens } from '@/theme/tokens';

import { DeliveryStatusBadge, HearingStatusBadge, ReminderStatusBadge, hearingPlace, hearingWhen } from '../components';
import { RecordOutcomeButton } from '../QuickOutcome';
import { useHearing, useHearingReminders } from '../queries';
import { hearingRoutes } from '../routes';
import type { Hearing, HearingLink } from '../types';
import { themedStyles } from '@/theme/themedStyles';

export { buildOutcome, type OutcomeDraft } from '../QuickOutcome';

/** Advocate: one hearing — details, adjournment chain, outcome and reminders. */
export function HearingDetailScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const query = useHearing(uuid);
  const hearing = query.data?.hearing;

  if (!hearing) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('hearings.detail.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const scheduled = hearing.status === 'scheduled';
  const canManage = can('hearings.manage');
  return (
    <Screen testID="hearing-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('hearings.detail.title') }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {hearingWhen(hearing, i18n.language)}
        </Text>
        <HearingStatusBadge status={hearing.status} />
        {hearing.case ? (
          <Link href={practiceRoutes.case(hearing.case.uuid)} asChild>
            <Text tone="primary" weight="semibold" accessibilityRole="link" testID="hearing-case">
              {[hearing.case.title, hearing.case.case_number].filter(Boolean).join(' · ')}
            </Text>
          </Link>
        ) : null}
      </View>

      <View style={s.wrapRow}>
        {canManage ? (
          <Link href={hearingRoutes.editHearing(hearing.uuid)} asChild>
            <Button title={scheduled ? t('practice.edit') : t('hearings.detail.correct')} size="sm" variant={scheduled ? 'primary' : 'secondary'} icon={Pencil} testID="edit-hearing" />
          </Link>
        ) : null}
        {hearing.case ? (
          <Link href={practiceRoutes.case(hearing.case.uuid)} asChild>
            <Button title={t('hearings.detail.openCase')} size="sm" variant="secondary" icon={Briefcase} />
          </Link>
        ) : null}
      </View>

      <Section title={t('hearings.detail.details')}>
        <DetailRows
          items={[
            { label: t('hearings.fields.court'), value: hearingPlace(hearing) },
            { label: t('hearings.fields.judge'), value: hearing.judge_name },
            { label: t('hearings.fields.purpose'), value: hearing.purpose },
            { label: t('hearings.fields.assignee'), value: hearing.assignee?.name },
            { label: t('hearings.fields.notes'), value: hearing.notes },
          ]}
        />
        {!hearingPlace(hearing) && !hearing.judge_name && !hearing.purpose && !hearing.notes ? <Text variant="small">{t('hearings.detail.noDetails')}</Text> : null}
      </Section>

      {hearing.previous || hearing.next ? (
        <Section title={t('hearings.detail.chain')} description={t('hearings.detail.chainHint')} testID="hearing-chain">
          {hearing.previous ? <ChainLink label={t('hearings.detail.previous')} link={hearing.previous} /> : null}
          {hearing.next ? <ChainLink label={t('hearings.detail.next')} link={hearing.next} /> : null}
        </Section>
      ) : null}

      {scheduled && canManage ? (
        <OutcomeForm key={hearing.uuid} hearing={hearing} />
      ) : scheduled ? null : (
        <Section title={t('hearings.outcome.title')} testID="hearing-outcome">
          <DetailRows
            items={[
              { label: t('hearings.fields.status'), value: t(`hearings.status.${hearing.status}`) },
              { label: t('hearings.fields.outcome'), value: hearing.outcome },
              { label: t('hearings.fields.reason'), value: hearing.adjournment_reason },
              { label: t('hearings.outcome.recordedAt'), value: formatDateTime(hearing.outcome_recorded_at, i18n.language) },
            ]}
          />
        </Section>
      )}

      <Reminders hearingUuid={hearing.uuid} />
    </Screen>
  );
}

function ChainLink({ label, link }: { label: string; link: HearingLink }) {
  const { t, i18n } = useTranslation();
  return (
    <Link href={hearingRoutes.hearing(link.uuid)} asChild>
      <Text tone="primary" weight="semibold" accessibilityRole="link">
        {`${label}: ${formatDay(link.hearing_date, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })} (${t(`hearings.status.${link.status}`)})`}
      </Text>
    </Link>
  );
}

function OutcomeForm({ hearing }: { hearing: Hearing }) {
  const { t } = useTranslation();
  return (
    <Card testID="hearing-outcome-prompt">
      <Text variant="small">{t('hearings.outcome.prompt')}</Text>
      <RecordOutcomeButton hearing={hearing} />
    </Card>
  );
}

function Reminders({ hearingUuid }: { hearingUuid: string }) {
  const { t, i18n } = useTranslation();
  const query = useHearingReminders(hearingUuid);
  const items = query.data?.items ?? [];
  return (
    <Section title={t('hearings.reminders.title')} description={t('hearings.reminders.description')} testID="hearing-reminders">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? <Text variant="small">{t('hearings.reminders.empty')}</Text> : null}
      {items.map((reminder) => (
        <View key={reminder.uuid} style={styles.reminder} testID={`reminder-${reminder.uuid}`}>
          <View style={s.between}>
            <View style={[s.wrapRow, s.flex]}>
              <BellRing size={16} color={tokens.color.muted} />
              <Text weight="semibold" style={s.flex}>
                {`${t(`hearings.reminders.audience.${reminder.audience}`)}${reminder.recipient ? `: ${reminder.recipient}` : ''}`}
              </Text>
            </View>
            <ReminderStatusBadge status={reminder.status} />
          </View>
          <Text variant="small">
            {[t('hearings.reminders.daysBefore', { count: reminder.days_before }), formatDateTime(reminder.sent_at ?? reminder.remind_at, i18n.language)].join(' · ')}
          </Text>
          {reminder.skip_reason ? (
            <Text variant="small">{t(`hearings.reminders.skip.${reminder.skip_reason}`, { defaultValue: reminder.skip_reason })}</Text>
          ) : null}
          {reminder.deliveries.length > 0 ? (
            <View style={s.wrapRow}>
              {reminder.deliveries.map((delivery) => (
                <View key={delivery.channel} style={styles.delivery}>
                  <Text variant="caption">{t(`notifications.channels.${delivery.channel}`, { defaultValue: delivery.channel })}</Text>
                  <ArrowRight size={12} color={tokens.color.muted} />
                  <DeliveryStatusBadge status={delivery.status} testID={`delivery-${reminder.uuid}-${delivery.channel}`} />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </Section>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  reminder: { gap: tokens.space.xs, paddingTop: tokens.space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
}));
