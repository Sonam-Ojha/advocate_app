import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Check, Pencil, Send, UserMinus, UserPlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { ConfirmAction, DetailRows, Section, practiceStyles as s } from '@/features/practice/components';

import { AdvocateSummary, NetworkState, networkReady } from '../components';
import { useAdvocate, useConnectionActions } from '../queries';
import { networkRoutes } from '../routes';
import type { AdvocateDetail, ContactVisibility } from '../types';

const MESSAGE_MAX = 300;

/** One advocate's public profile, with the connection and referral actions the server's state allows. */
export function AdvocateProfileScreen() {
  const { t } = useTranslation();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const query = useAdvocate(uuid);
  const advocate = query.data;

  return (
    <Screen testID="advocate-profile" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: advocate?.name ?? t('network.advocate.title') }} />
      <NetworkState query={query} />
      {advocate && networkReady(query) ? <Profile advocate={advocate} /> : null}
    </Screen>
  );
}

function Profile({ advocate }: { advocate: AdvocateDetail }) {
  const { t } = useTranslation();
  const list = (values: string[]) => (values.length > 0 ? values.join(', ') : null);

  /** The value when it is shared with this reader, otherwise why it is not shown. */
  const contact = (value: string | null, visibility: ContactVisibility): string => {
    if (value) return value;
    return visibility === 'connections' && advocate.connection.state !== 'connected' ? t('network.advocate.contactConnectionsOnly') : t('network.advocate.contactNotShared');
  };

  return (
    <>
      <Section title={advocate.name} testID="advocate-summary">
        <AdvocateSummary advocate={advocate} size={64} />
        {advocate.availability_note ? <Text variant="small">{advocate.availability_note}</Text> : null}
      </Section>

      <ConnectionActions advocate={advocate} />

      {advocate.about ? (
        <Section title={t('network.advocate.about')} testID="advocate-about">
          <Text>{advocate.about}</Text>
        </Section>
      ) : null}

      <Section title={t('network.advocate.practice')} testID="advocate-practice">
        <DetailRows
          items={[
            { label: t('network.fields.practiceAreas'), value: list(advocate.practice_areas.map((area) => t(`practice.category.${area}`, { defaultValue: area }))) },
            { label: t('network.fields.courts'), value: list(advocate.courts) },
            { label: t('network.fields.practicingSince'), value: advocate.practicing_since },
            { label: t('network.fields.qualifications'), value: list(advocate.qualifications) },
            { label: t('network.fields.languages'), value: list(advocate.languages) },
          ]}
        />
      </Section>

      <Section title={t('network.advocate.contact')} description={t('network.advocate.contactHint')} testID="advocate-contact">
        <DetailRows
          items={[
            { label: t('network.fields.phone'), value: contact(advocate.contact.phone, advocate.contact.phone_visibility) },
            { label: t('network.fields.email'), value: contact(advocate.contact.email, advocate.contact.email_visibility) },
            { label: t('network.fields.officeAddress'), value: advocate.office_address },
          ]}
        />
      </Section>
    </>
  );
}

function ConnectionActions({ advocate }: { advocate: AdvocateDetail }) {
  const { t } = useTranslation();
  const { request, accept, reject, remove } = useConnectionActions();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const { state, uuid } = advocate.connection;
  const error = request.error ?? accept.error ?? reject.error ?? remove.error;
  const failure = formError(error, t('practice.saveError'), t('auth.networkError'));
  const errors = fieldErrors(request.error);
  const busy = request.isPending || accept.isPending || reject.isPending || remove.isPending;

  if (state === 'self') {
    return (
      <Section title={t('network.advocate.yourProfile')} description={t('network.advocate.yourProfileHint')} testID="connection-actions">
        <Link href={networkRoutes.profile} asChild>
          <Button title={t('network.nav.profile')} variant="secondary" icon={Pencil} testID="edit-own-profile" />
        </Link>
      </Section>
    );
  }

  return (
    <Section title={t('network.advocate.connection')} description={t(`network.advocate.stateHint.${state}`)} testID="connection-actions">
      {failure ? <Notice tone="danger" message={failure} testID="connection-error" /> : null}

      {state === 'none' && !asking ? <Button title={t('network.actions.connect')} icon={UserPlus} onPress={() => setAsking(true)} testID="connect" /> : null}
      {state === 'none' && asking ? (
        <View style={s.gap} testID="connect-panel">
          <TextField
            label={t('network.actions.message')}
            hint={t('network.actions.messageHint', { count: MESSAGE_MAX })}
            value={message}
            onChangeText={setMessage}
            error={errors.message}
            multiline
            style={s.multiline}
            maxLength={MESSAGE_MAX}
            testID="connect-message"
          />
          <View style={s.wrapRow}>
            <Button
              title={t('network.actions.sendRequest')}
              icon={Send}
              loading={request.isPending}
              disabled={busy}
              onPress={() => request.mutate({ advocate: advocate.uuid, message: message.trim() || null }, { onSuccess: () => setAsking(false) })}
              testID="send-request"
            />
            <Button title={t('practice.cancel')} variant="ghost" disabled={busy} onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : null}

      {state === 'pending_sent' && uuid ? (
        <ConfirmAction
          label={t('network.actions.withdraw')}
          question={t('network.actions.withdrawQuestion', { name: advocate.name })}
          confirmLabel={t('network.actions.withdraw')}
          icon={X}
          pending={remove.isPending}
          onConfirm={() => remove.mutate(uuid)}
        />
      ) : null}

      {state === 'pending_received' && uuid ? (
        <View style={s.wrapRow}>
          <Button title={t('network.actions.accept')} icon={Check} loading={accept.isPending} disabled={busy} onPress={() => accept.mutate(uuid)} testID="accept-connection" />
          <Button title={t('network.actions.decline')} variant="secondary" icon={X} loading={reject.isPending} disabled={busy} onPress={() => reject.mutate(uuid)} testID="decline-connection" />
        </View>
      ) : null}

      {state === 'connected' && uuid ? (
        <ConfirmAction
          label={t('network.actions.remove')}
          question={t('network.actions.removeQuestion', { name: advocate.name })}
          confirmLabel={t('network.actions.remove')}
          variant="danger"
          icon={UserMinus}
          pending={remove.isPending}
          onConfirm={() => remove.mutate(uuid)}
        />
      ) : null}

      <Link href={networkRoutes.newReferral({ advocate: advocate.uuid })} asChild>
        <Button title={t('referrals.refer')} variant="secondary" icon={Send} testID="refer-case" />
      </Link>
    </Section>
  );
}
