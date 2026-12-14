import { useMutation } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { KeyRound, LogIn, RotateCw, Send } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Notice, TextField } from '@/components/ui';
import { authApi } from '@/features/auth/api';
import { AuthForm } from '@/features/auth/AuthForm';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Password reset inside the app (owner rule 2026-12-14, KNOWN_ISSUES #198: clients never leave the app; advocates may use it too):
 * 1. the email gets a one-time code (the server answers the same whether or not the account exists);
 * 2. the code and the new password are entered here; every signed-in device is signed out, then the person signs in again.
 */
export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const minPassword = usePublicConfig().data?.auth?.password_min_length ?? 8;
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  const forgot = useMutation({ mutationFn: authApi.forgotPassword, onSuccess: () => setStep('code') });
  const reset = useMutation({ mutationFn: authApi.resetPassword });
  const sendErrors = fieldErrors(forgot.error);
  const sendMessage = formError(forgot.error, t('auth.genericError'), t('auth.networkError'));
  const errors = fieldErrors(reset.error);
  const message = formError(reset.error, t('auth.genericError'), t('auth.networkError'));
  const testCode = forgot.data && 'test_code' in forgot.data ? forgot.data.test_code : null;

  if (reset.isSuccess) {
    return (
      <AuthForm title={t('auth.forgotTitle')} testID="forgot-screen">
        <View style={styles.form}>
          <Notice tone="success" message={t('auth.resetDone')} testID="reset-done" />
          <Link href="/sign-in" asChild>
            <Button title={t('nav.signIn')} icon={LogIn} block testID="reset-sign-in" />
          </Link>
        </View>
      </AuthForm>
    );
  }

  if (step === 'code') {
    return (
      <AuthForm title={t('auth.forgotTitle')} description={t('auth.resetCodeSent', { email })} testID="forgot-screen">
        <View style={styles.form}>
          {testCode ? (
            <Notice tone="warning" title={t('auth.testModeTitle')} message={`${t('auth.resetTestCode')} ${testCode}`} testID="reset-test-code" />
          ) : null}
          {message ? <Notice tone="danger" message={message} /> : null}
          {sendMessage ? <Notice tone="danger" message={sendMessage} /> : null}
          <TextField
            label={t('auth.resetCode')}
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 8))}
            error={errors.code}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={8}
            testID="reset-code"
          />
          <TextField
            label={t('account.newPassword')}
            hint={t('auth.passwordHint', { min: minPassword })}
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry
            autoComplete="new-password"
            testID="reset-password"
          />
          <TextField
            label={t('auth.passwordConfirm')}
            value={confirmation}
            onChangeText={setConfirmation}
            error={errors.password_confirmation}
            secureTextEntry
            autoComplete="new-password"
            testID="reset-password-confirm"
          />
          <Button
            title={t('auth.resetSubmit')}
            icon={KeyRound}
            loading={reset.isPending}
            disabled={code.length < 4 || password === ''}
            block
            onPress={() => reset.mutate({ email, code, password, password_confirmation: confirmation })}
            testID="reset-submit"
          />
          <View style={styles.row}>
            <Button
              variant="ghost"
              size="sm"
              title={t('auth.resetOtherEmail')}
              onPress={() => {
                forgot.reset();
                reset.reset();
                setCode('');
                setStep('email');
              }}
            />
            <Button variant="ghost" size="sm" icon={RotateCw} title={t('auth.resetNewCode')} loading={forgot.isPending} onPress={() => forgot.mutate({ email })} />
          </View>
        </View>
      </AuthForm>
    );
  }

  return (
    <AuthForm title={t('auth.forgotTitle')} description={t('auth.forgotSubtitle')} testID="forgot-screen">
      <View style={styles.form}>
        {sendMessage ? <Notice tone="danger" message={sendMessage} /> : null}
        <TextField label={t('auth.email')} value={email} onChangeText={setEmail} error={sendErrors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="forgot-email" />
        <Button title={t('auth.sendResetCode')} icon={Send} loading={forgot.isPending} block onPress={() => forgot.mutate({ email })} testID="forgot-send" />
        <Button variant="ghost" size="sm" title={t('auth.resetHaveCode')} disabled={!email.includes('@')} onPress={() => setStep('code')} testID="forgot-have-code" />
      </View>
    </AuthForm>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.space.sm },
}));
