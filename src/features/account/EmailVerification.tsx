import { useMutation } from '@tanstack/react-query';
import { MailCheck, MailWarning, Send } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Notice, TextField } from '@/components/ui';
import { softTone } from '@/components/ui/tones';
import { accountApi } from '@/features/auth/api';
import { useAuth } from '@/features/auth/context';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import type { AuthUser } from '@/features/auth/types';
import { ApiError } from '@/lib/api/client';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

/** Message for a refused "Send code": cooldown (with seconds), hourly limit, throttle, others from the server. */
function sendError(error: unknown, t: TFunction): string | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.code === 'email_code_cooldown') {
      const seconds = Number(error.meta?.retry_after);
      return Number.isFinite(seconds) && seconds > 0 ? t('account.emailVerification.cooldown', { count: seconds }) : error.message;
    }
    if (error.code === 'email_code_limit') return t('account.emailVerification.limit');
    if (error.code === 'too_many_requests') return t('account.emailVerification.throttled');
  }
  return formError(error, t('auth.genericError'), t('auth.networkError'));
}

/**
 * Proves the profile email belongs to the user (Phase 09): a one-time code by
 * email, typed back here. Chamber invitations sent to an email reach the
 * account only once it is verified. Remount (key) when the email changes.
 */
export function EmailVerification({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [code, setCode] = useState('');
  const send = useMutation({ mutationFn: accountApi.sendEmailVerification });
  const verify = useMutation({
    mutationFn: accountApi.verifyEmail,
    onSuccess: ({ user: updated }) => setUser(updated),
  });

  if (!user.email) return null;

  if (user.email_verified_at) {
    return (
      <View style={styles.verifiedBox} testID="email-verification">
        <View style={styles.inline}>
          <Badge tone="success" icon={MailCheck} label={t('account.verified')} testID="email-verification-status" />
        </View>
        {verify.isSuccess ? <Notice tone="success" message={t('account.emailVerification.verified')} /> : null}
      </View>
    );
  }

  const sent = send.data;
  const sendMessage = sendError(send.error, t);
  const verifyErrors = fieldErrors(verify.error);
  const verifyMessage = formError(verify.error, t('auth.genericError'), t('auth.networkError'));

  return (
    <View style={styles.box} testID="email-verification">
      <View style={styles.row}>
        <MailWarning size={18} color={softTone.warning.foreground} />
        <Text variant="small" weight="semibold" style={styles.grow} accessibilityLabel={t('account.emailVerification.description', { email: user.email })}>
          {t('account.emailVerification.title')}
        </Text>
        <Badge tone="warning" label={t('account.notVerified')} testID="email-verification-status" />
      </View>

      {sendMessage ? <Notice tone="danger" message={sendMessage} testID="email-send-error" /> : null}
      {sent ? (
        sent.delivery === 'pending_provider' ? (
          <Notice tone="warning" message={t('account.emailVerification.pendingProvider')} testID="email-code-pending" />
        ) : (
          <Notice tone="success" message={t('account.emailVerification.sent', { email: user.email })} testID="email-code-sent" />
        )
      ) : null}
      {sent?.test_code ? (
        <Notice tone="warning" title={t('account.emailVerification.devTitle')} message={t('account.emailVerification.devCode', { code: sent.test_code })} testID="email-test-code" />
      ) : null}

      <Button
        title={sent ? t('account.emailVerification.resend') : t('account.emailVerification.send')}
        variant={sent ? 'secondary' : 'primary'}
        size="sm"
        icon={Send}
        loading={send.isPending}
        onPress={() => send.mutate()}
        block
        testID="email-send-code"
      />

      {sent ? (
        <>
          {verifyMessage ? <Notice tone="danger" message={verifyMessage} /> : null}
          <TextField
            label={t('account.emailVerification.codeLabel')}
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, ''))}
            error={verifyErrors.code}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={8}
            testID="email-code-input"
          />
          <Button
            title={t('account.emailVerification.verify')}
            icon={MailCheck}
            disabled={code.length < 4}
            loading={verify.isPending}
            onPress={() => verify.mutate(code)}
            block
            testID="email-verify"
          />
        </>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  box: { gap: tokens.space.sm + 2, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, backgroundColor: softTone.warning.background },
  verifiedBox: { gap: tokens.space.sm, marginTop: -tokens.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  grow: { flex: 1, minWidth: 0 },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.sm },
}));
