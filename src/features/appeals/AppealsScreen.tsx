/**
 * More → Appeals (Phase 16): ask the moderators to look again at a restriction on my account (community or messaging) or the
 * removal of my own post or comment, follow my appeals and withdraw one that is still waiting. The screen shows the decision
 * and its reason only — never who moderated or who reported.
 */
import { Stack } from 'expo-router';
import { Gavel, Scale, Send, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, TextField, useToast, type Tone } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { ConfirmAction, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { apiErrorText } from '@/lib/api/errorText';

import { useAppealable, useAppealActions, useAppeals } from './queries';
import { APPEAL_ERRORS, APPEAL_MAX_STATEMENT, APPEAL_MIN_STATEMENT, type Appeal, type AppealStatus, type AppealSubjectType } from './types';

const STATUS_TONE: Record<AppealStatus, Tone> = { pending: 'warning', upheld: 'neutral', overturned: 'success', withdrawn: 'neutral' };

export function AppealsScreen() {
  const { t, i18n } = useTranslation();
  const appealable = useAppealable();
  const appeals = useAppeals();
  const refresh = () => {
    void appealable.refetch();
    void appeals.refetch();
  };
  const restrictions = appealable.data?.restrictions ?? [];
  const removals = appealable.data?.removals ?? [];

  return (
    <Screen testID="appeals-screen" refreshing={appealable.isRefetching || appeals.isRefetching} onRefresh={refresh}>
      <Stack.Screen options={{ title: t('appeals.title') }} />
      <Text variant="small">{t('appeals.description')}</Text>

      <Section title={t('appeals.appealableTitle')} description={t('appeals.appealableDescription')} testID="appealable">
        <QueryState isPending={appealable.isPending} isError={appealable.isError} error={appealable.error} retrying={appealable.isFetching} skeleton="rows" onRetry={() => void appealable.refetch()} />
        {appealable.data && restrictions.length === 0 && removals.length === 0 ? (
          <EmptyState icon={Scale} title={t('appeals.nothingTitle')} description={t('appeals.nothingDescription')} />
        ) : null}
        <View style={s.gap}>
          {restrictions.map((item) => (
            <AppealableItem
              key={item.uuid}
              subjectType="restriction"
              subject={item.uuid}
              title={t(`appeals.restriction.${item.kind}`)}
              details={[item.reason, item.ends_at ? t('appeals.until', { date: formatDateTime(item.ends_at, i18n.language) }) : t('appeals.noEnd')]}
              openAppeal={item.open_appeal}
            />
          ))}
          {removals.map((item) => (
            <AppealableItem
              key={item.uuid}
              subjectType="action"
              subject={item.uuid}
              title={item.title ? t(`appeals.removal.${item.content_type}Named`, { title: item.title }) : t(`appeals.removal.${item.content_type}`)}
              details={[item.reason, item.removed_at ? t('appeals.removedOn', { date: formatDateTime(item.removed_at, i18n.language) }) : null]}
              openAppeal={item.open_appeal}
            />
          ))}
        </View>
      </Section>

      <Section title={t('appeals.mineTitle')} testID="my-appeals">
        <QueryState isPending={appeals.isPending} isError={appeals.isError} error={appeals.error} retrying={appeals.isFetching} skeleton="rows" onRetry={() => void appeals.refetch()} />
        {appeals.data && appeals.data.items.length === 0 ? <Text variant="small">{t('appeals.mineEmpty')}</Text> : null}
        <View style={s.gap}>
          {appeals.data?.items.map((appeal) => (
            <AppealRow key={appeal.uuid} appeal={appeal} />
          ))}
        </View>
      </Section>
    </Screen>
  );
}

function AppealableItem({
  subjectType,
  subject,
  title,
  details,
  openAppeal,
}: {
  subjectType: AppealSubjectType;
  subject: string;
  title: string;
  details: (string | null)[];
  openAppeal: string | null;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { create } = useAppealActions();
  const [writing, setWriting] = useState(false);
  const [statement, setStatement] = useState('');
  const mine = create.variables?.subject === subject;
  const failure = mine ? apiErrorText(create.error, t, 'appeals', APPEAL_ERRORS) : null;
  const short = statement.trim().length < APPEAL_MIN_STATEMENT;

  return (
    <Card style={s.gap} testID={`appealable-${subject}`}>
      <View style={s.between}>
        <Text weight="semibold" style={s.flex}>
          {title}
        </Text>
        {openAppeal ? <Badge tone="warning" label={t('appeals.status.pending')} /> : null}
      </View>
      {details.filter(Boolean).map((line) => (
        <Text key={line} variant="small">
          {line}
        </Text>
      ))}
      {openAppeal ? null : writing ? (
        <>
          <TextField
            label={t('appeals.statement')}
            value={statement}
            onChangeText={setStatement}
            multiline
            maxLength={APPEAL_MAX_STATEMENT}
            hint={t('appeals.statementHint', { min: APPEAL_MIN_STATEMENT })}
            style={s.multiline}
            testID={`appeal-statement-${subject}`}
          />
          {failure ? (
            <View accessibilityLiveRegion="assertive">
              <Notice tone="danger" message={failure} testID={`appeal-error-${subject}`} />
            </View>
          ) : null}
          <View style={s.wrapRow}>
            <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={() => setWriting(false)} />
            <Button
              title={t('appeals.send')}
              icon={Send}
              size="sm"
              disabled={short}
              loading={create.isPending && mine}
              onPress={() =>
                create.mutate(
                  { subject_type: subjectType, subject, statement: statement.trim() },
                  {
                    onSuccess: () => {
                      setWriting(false);
                      setStatement('');
                      toast.show({ message: t('appeals.sent'), tone: 'success' });
                    },
                  },
                )
              }
              testID={`appeal-send-${subject}`}
            />
          </View>
        </>
      ) : (
        <Button title={t('appeals.appeal')} icon={Gavel} variant="secondary" size="sm" onPress={() => setWriting(true)} testID={`appeal-start-${subject}`} />
      )}
    </Card>
  );
}

function AppealRow({ appeal }: { appeal: Appeal }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { withdraw } = useAppealActions();
  const failure = withdraw.variables === appeal.uuid ? apiErrorText(withdraw.error, t, 'appeals', APPEAL_ERRORS) : null;
  const subject =
    appeal.subject_type === 'restriction'
      ? t(`appeals.restriction.${appeal.restriction_kind ?? 'community'}`)
      : t(`appeals.removal.${appeal.content_type ?? 'post'}`);
  return (
    <Card style={s.gap} testID={`appeal-${appeal.uuid}`}>
      <View style={s.between}>
        <Text weight="semibold" style={s.flex}>
          {subject}
        </Text>
        <Badge tone={STATUS_TONE[appeal.status]} label={t(`appeals.status.${appeal.status}`)} />
      </View>
      <Text variant="small">{appeal.statement}</Text>
      {appeal.created_at ? <Text variant="caption">{t('appeals.sentOn', { date: formatDateTime(appeal.created_at, i18n.language) })}</Text> : null}
      {appeal.decision_reason ? <Notice title={t('appeals.decision')} message={appeal.decision_reason} /> : null}
      {failure ? <Notice tone="danger" message={failure} testID={`appeal-withdraw-error-${appeal.uuid}`} /> : null}
      {appeal.status === 'pending' ? (
        <ConfirmAction
          label={t('appeals.withdraw')}
          question={t('appeals.withdrawQuestion')}
          confirmLabel={t('appeals.withdrawConfirm')}
          icon={Undo2}
          pending={withdraw.isPending}
          onConfirm={() => withdraw.mutate(appeal.uuid, { onSuccess: () => toast.show({ message: t('appeals.withdrawn'), tone: 'success' }) })}
        />
      ) : null}
    </Card>
  );
}
