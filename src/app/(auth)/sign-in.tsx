import { useMutation } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { LogIn, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { authApi } from '@/features/auth/api';
import { AuthForm } from '@/features/auth/AuthForm';
import { useAuth } from '@/features/auth/context';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { OtpCodeField } from '@/features/auth/OtpCodeField';
import { useOtpRequest } from '@/features/auth/useOtpRequest';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Sign in with the mobile number and a one-time code only (owner rule 2026-12-16): advocates never sign in with email and
 * password in the app.
 */
export default function SignInScreen() {
  const { t } = useTranslation();
  const auth = usePublicConfig().data?.auth;
  const otpEnabled = auth?.mobile_otp_enabled ?? true;

  return (
    <AuthForm
      title={t('auth.signInTitle')}
      description={t('auth.signInSubtitle')}
      testID="sign-in-screen"
      footer={
        <View style={styles.footer}>
          <Text variant="small">{t('auth.noAccount')}</Text>
          <Link href="/register" asChild>
            <Button variant="ghost" size="sm" title={t('auth.createAccount')} />
          </Link>
        </View>
      }
    >
      {otpEnabled ? <MobileSignIn otpLength={auth?.otp_length ?? 6} /> : <Notice tone="warning" message={t('auth.methodsDisabled')} />}
    </AuthForm>
  );
}

function MobileSignIn({ otpLength }: { otpLength: number }) {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const otp = useOtpRequest('login');
  const verify = useMutation({ mutationFn: authApi.otpLogin, onSuccess: signIn });

  const error = verify.error ?? otp.error;
  const errors = fieldErrors(error);
  const message = formError(error, t('auth.genericError'), t('auth.networkError'));

  return (
    <View style={styles.form}>
      {message ? <Notice tone="danger" message={message} /> : null}
      {otp.sent ? (
        <OtpCodeField
          sent={otp.sent}
          length={otpLength}
          code={code}
          onCodeChange={setCode}
          error={errors.code}
          resendIn={otp.resendIn}
          resending={otp.sending}
          onResend={() => otp.send(otp.sent!.phone)}
          onChangeNumber={() => {
            otp.reset();
            verify.reset();
            setCode('');
          }}
        />
      ) : (
        <TextField
          label={t('auth.phone')}
          hint={t('auth.phoneHint')}
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
      )}
      {otp.sent ? (
        <Button
          title={t('auth.verifySignIn')}
          icon={LogIn}
          loading={verify.isPending}
          block
          onPress={() => verify.mutate({ phone: otp.sent!.phone, code })}
        />
      ) : (
        <>
          <Button title={t('auth.sendCode')} icon={Smartphone} loading={otp.sending} block onPress={() => otp.send(phone)} />
          {/* Invited clients sign in with the invited number; the first sign-in makes their account (2026-12-23). */}
          <Text variant="small" style={styles.hint} testID="client-sign-in-hint">
            {t('auth.clientSignInHint')}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.md },
  hint: { textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: tokens.space.xs },
}));
