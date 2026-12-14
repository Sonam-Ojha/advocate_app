/**
 * More → Delete my account (Phase 16; advocates and clients): ask the platform team to close the account, follow the request
 * and cancel it while it waits. Said plainly: approval deactivates the account (no more sign-in); the data is not erased
 * automatically, and the request can be declined.
 */
import { Stack } from 'expo-router';
import { Undo2, UserX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice, TextField, useToast, type Tone } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { ToggleRow } from '@/features/finance/components';
import { ConfirmAction, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { apiErrorText } from '@/lib/api/errorText';

import { DELETION_ERRORS, useDeletionActions, useDeletionRequest, type DeletionRequest, type DeletionStatus } from './deletion';

const STATUS_TONE: Record<DeletionStatus, Tone> = { pending: 'warning', approved: 'danger', declined: 'neutral', cancelled: 'neutral' };

export function DeletionRequestScreen() {
  const { t } = useTranslation();
  const query = useDeletionRequest();
  const latest = query.data ?? null;
  return (
    <Screen testID="deletion-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('accountDeletion.title') }} />
      <Notice tone="warning" title={t('accountDeletion.whatHappensTitle')} message={t('accountDeletion.whatHappens')} testID="deletion-explainer" />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="form" onRetry={() => void query.refetch()} />
      {query.isSuccess ? (
        <>
          {latest ? <RequestCard request={latest} /> : null}
          {latest?.status === 'pending' || latest?.status === 'approved' ? null : <RequestForm />}
        </>
      ) : null}
    </Screen>
  );
}

function RequestCard({ request }: { request: DeletionRequest }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { cancel } = useDeletionActions();
  const failure = apiErrorText(cancel.error, t, 'accountDeletion', DELETION_ERRORS);
  return (
    <Card padding="lg" style={s.gap} testID="deletion-request">
      <View style={s.between}>
        <Text variant="heading" accessibilityRole="header" style={s.flex}>
          {t('accountDeletion.requestTitle')}
        </Text>
        <Badge tone={STATUS_TONE[request.status]} label={t(`accountDeletion.status.${request.status}`)} testID="deletion-status" />
      </View>
      <Text variant="small">{t(`accountDeletion.statusHelp.${request.status}`)}</Text>
      {request.requested_at ? <Text variant="caption">{t('accountDeletion.requestedOn', { date: formatDateTime(request.requested_at, i18n.language) })}</Text> : null}
      {request.reason ? <Text variant="small">{t('accountDeletion.yourReason', { reason: request.reason })}</Text> : null}
      {request.response ? <Notice title={t('accountDeletion.response')} message={request.response} /> : null}
      {failure ? <Notice tone="danger" message={failure} testID="deletion-cancel-error" /> : null}
      {request.status === 'pending' ? (
        <ConfirmAction
          label={t('accountDeletion.cancel')}
          question={t('accountDeletion.cancelQuestion')}
          confirmLabel={t('accountDeletion.cancelConfirm')}
          icon={Undo2}
          pending={cancel.isPending}
          onConfirm={() => cancel.mutate(undefined, { onSuccess: () => toast.show({ message: t('accountDeletion.cancelled'), tone: 'success' }) })}
        />
      ) : null}
    </Card>
  );
}

function RequestForm() {
  const { t } = useTranslation();
  const toast = useToast();
  const { request } = useDeletionActions();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const failure = apiErrorText(request.error, t, 'accountDeletion', DELETION_ERRORS);
  return (
    <Section title={t('accountDeletion.formTitle')} description={t('accountDeletion.formDescription')} testID="deletion-form">
      <TextField label={t('accountDeletion.reason')} value={reason} onChangeText={setReason} multiline maxLength={1000} hint={t('accountDeletion.reasonHint')} style={s.multiline} testID="deletion-reason" />
      <ToggleRow label={t('accountDeletion.confirm')} description={t('accountDeletion.confirmHint')} value={confirmed} onChange={setConfirmed} testID="deletion-confirm" />
      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="deletion-error" />
        </View>
      ) : null}
      <Button
        title={t('accountDeletion.submit')}
        icon={UserX}
        variant="danger"
        disabled={!confirmed}
        loading={request.isPending}
        onPress={() => request.mutate(reason, { onSuccess: () => toast.show({ message: t('accountDeletion.requested'), tone: 'success' }) })}
        testID="submit-deletion"
      />
    </Section>
  );
}
