import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { CheckCircle2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { EmailVerification } from '@/features/account/EmailVerification';
import { useAuth } from '@/features/auth/context';
import { formError } from '@/features/auth/formErrors';
import { invitationTokenFrom } from '@/features/auth/invitation';
import { Section } from '@/features/practice/components';
import { practiceRoutes } from '@/features/practice/routes';
import { ApiError, apiRequest } from '@/lib/api/client';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

interface InvitationPreview {
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  client_name: string | null;
  advocate_name: string | null;
  practice_name: string | null;
}

/**
 * More → Accept an invitation (Phase 18). A client pastes their advocate's invitation link (or arrives here after registering
 * with one) and accepts it; their cases join the account. An invitation sent to an email address needs that address verified
 * first (#196): the verification step is shown here. The server decides; this screen only shows its answer.
 */
export function InvitationAcceptScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ token?: string; verify?: string }>();
  const [input, setInput] = useState(typeof params.token === 'string' ? params.token : '');
  const token = invitationTokenFrom(input);

  const preview = useQuery({
    queryKey: ['client-invitation', token],
    queryFn: () => apiRequest<InvitationPreview>(`/invitations/${encodeURIComponent(token ?? '')}`),
    enabled: token !== null,
    retry: false,
  });
  const accept = useMutation({
    mutationFn: () => apiRequest<{ client_name: string; cases_count: number }>(`/invitations/${encodeURIComponent(token ?? '')}/accept`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['practice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const refusedUnverified = accept.error instanceof ApiError && accept.error.code === 'invitation_email_unverified';
  const needsVerification = Boolean(user?.email && !user.email_verified_at && (refusedUnverified || params.verify === 'email'));
  const acceptMessage = refusedUnverified ? null : formError(accept.error, t('auth.genericError'), t('auth.networkError'));
  const data = preview.data;
  const open = data?.status === 'pending';

  if (accept.isSuccess) {
    return (
      <Screen testID="invitation-accept-screen">
        <Stack.Screen options={{ title: t('clientInvitation.title') }} />
        <Section title={t('clientInvitation.acceptedTitle')} testID="invitation-accepted">
          <Text>{t('clientInvitation.accepted', { count: accept.data.cases_count })}</Text>
          <Link href={practiceRoutes.myCases} asChild>
            <Button title={t('clientInvitation.openCases')} style={styles.alignStart} />
          </Link>
        </Section>
      </Screen>
    );
  }

  return (
    <Screen testID="invitation-accept-screen">
      <Stack.Screen options={{ title: t('clientInvitation.title') }} />
      <Section title={t('clientInvitation.title')} description={t('clientInvitation.description')}>
        <View style={styles.body}>
          <TextField
            label={t('clientInvitation.linkLabel')}
            value={input}
            onChangeText={(value) => {
              setInput(value);
              accept.reset();
            }}
            error={input.trim() !== '' && token === null ? t('auth.invitation.invalid') : undefined}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            testID="invitation-link-field"
          />

          {token && preview.isError ? <Notice tone="danger" message={t('clientInvitation.notFound')} testID="invitation-not-found" /> : null}
          {data ? (
            open ? (
              <Text variant="small" testID="invitation-from">
                {t('clientInvitation.from', { advocate: data.advocate_name ?? '', name: data.client_name ?? '' })}
              </Text>
            ) : (
              <Notice tone="warning" message={t(`clientInvitation.state_${data.status}`)} testID="invitation-state" />
            )
          ) : null}

          {needsVerification && user ? (
            <View style={styles.body} testID="invitation-verify-email">
              <Notice tone="info" message={t('clientInvitation.verifyFirst')} />
              <EmailVerification key={`email-${user.email ?? ''}`} user={user} />
            </View>
          ) : null}

          {acceptMessage ? <Notice tone="danger" message={acceptMessage} /> : null}

          <Button
            title={t('clientInvitation.accept')}
            icon={CheckCircle2}
            disabled={!token || !open || needsVerification}
            loading={accept.isPending}
            onPress={() => accept.mutate()}
            testID="invitation-accept"
          />
        </View>
      </Section>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    body: { gap: tokens.space.sm + 4 },
    alignStart: { alignSelf: 'flex-start' },
  }),
);
