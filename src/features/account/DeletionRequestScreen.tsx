/**
 * More → Delete my account (advocates and clients): closes the account at once (deactivated, signed out everywhere). Said
 * plainly before anything is sent: the data is not erased.
 */
import { Stack } from 'expo-router';
import { UserX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Button, Notice, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { ToggleRow } from '@/features/finance/components';
import { Section, practiceStyles as s } from '@/features/practice/components';
import { apiErrorText } from '@/lib/api/errorText';

import { DELETION_ERRORS, useDeleteAccount } from './deletion';

export function DeletionRequestScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { signOut } = useAuth();
  const remove = useDeleteAccount();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const failure = apiErrorText(remove.error, t, 'accountDeletion', DELETION_ERRORS);
  return (
    <Screen testID="deletion-screen">
      <Stack.Screen options={{ title: t('accountDeletion.title') }} />
      <Notice tone="warning" title={t('accountDeletion.whatHappensTitle')} message={t('accountDeletion.whatHappens')} testID="deletion-explainer" />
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
          loading={remove.isPending}
          // The account is closed and every session ended: leave the signed-in area.
          onPress={() =>
            remove.mutate(reason, {
              onSuccess: () => {
                toast.show({ message: t('accountDeletion.done'), tone: 'success' });
                void signOut();
              },
            })
          }
          testID="submit-deletion"
        />
      </Section>
    </Screen>
  );
}
