import { useMutation } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { LogIn, Mail, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, SegmentedControl, TextField } from '@/components/ui';
import { authApi } from '@/features/auth/api';
import { AuthForm } from '@/features/auth/AuthForm';
import { useAuth } from '@/features/auth/context';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { OtpCodeField } from '@/features/auth/OtpCodeField';
import { useOtpRequest } from '@/features/auth/useOtpRequest';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

type Method = 'mobile' | 'email';

/** Sign in with mobile OTP (default on phones) or email and password. */
export default function SignInScreen() {
  const { t } = useTranslation();
  const auth = usePublicConfig().data?.auth;
  const emailEnabled = auth?.email_password_enabled ?? true;
  const otpEnabled = auth?.mobile_otp_enabled ?? true;
  const [choice, setChoice] = useState<Method>('mobile');
  const method: Method = !otpEnabled ? 'email' : !emailEnabled ? 'mobile' : choice;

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
      {!emailEnabled && !otpEnabled ? (
        <Notice tone="warning" message={t('auth.methodsDisabled')} />
      ) : (
        <>
          {emailEnabled && otpEnabled ? (
            <SegmentedControl
              label={t('auth.methodLabel')}
              value={method}
              onChange={setChoice}
              options={[
                { value: 'mobile', label: t('auth.methodMobile'), icon: Smartphone },
                { value: 'email', label: t('auth.methodEmail'), icon: Mail },
              ]}
            />
          ) : null}
          {method === 'email' ? <EmailSignIn /> : <MobileSignIn otpLength={auth?.otp_length ?? 6} />}
        </>
      )}
    </AuthForm>
  );
}

function EmailSignIn() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({ mutationFn: authApi.login, onSuccess: signIn });
  const errors = fieldErrors(login.error);
  const message = formError(login.error, t('auth.genericError'), t('auth.networkError'));

  return (
    <View style={styles.form}>
      {message ? <Notice tone="danger" message={message} /> : null}
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
      />
      <Link href="/forgot-password" asChild>
        <Button variant="ghost" size="sm" title={t('auth.forgot')} />
      </Link>
      <Button title={t('auth.submitSignIn')} icon={LogIn} loading={login.isPending} block onPress={() => login.mutate({ email, password })} />
    </View>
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
        <Button title={t('auth.sendCode')} icon={Smartphone} loading={otp.sending} block onPress={() => otp.send(phone)} />
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.md },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: tokens.space.xs },
}));
