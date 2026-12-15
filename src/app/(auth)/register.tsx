import { useMutation } from '@tanstack/react-query';
import { Link, useLocalSearchParams } from 'expo-router';
import { Mail, Smartphone, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, SegmentedControl, TextField } from '@/components/ui';
import { setAfterSignIn } from '@/features/auth/afterSignIn';
import { authApi } from '@/features/auth/api';
import { AuthForm } from '@/features/auth/AuthForm';
import { useAuth } from '@/features/auth/context';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { invitationTokenFrom } from '@/features/auth/invitation';
import { OtpCodeField } from '@/features/auth/OtpCodeField';
import type { RegistrableRole, TokenSession } from '@/features/auth/types';
import { useOtpRequest } from '@/features/auth/useOtpRequest';
import { clientInvitationRoutes } from '@/features/clientInvitation/routes';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

type Method = 'mobile' | 'email';

/**
 * Create account: advocates only. Advocates start immediately; verification is optional.
 * Clients never sign up on their own (owner rule 2026-12-15): a client registers only from their advocate's case invitation,
 * by opening `/register?invitation=TOKEN` or choosing "Invited by your advocate?" and pasting the link. The server checks the
 * invitation (open, not used, the mobile number or email it was sent to) and refuses a client registration without one.
 */
export default function RegisterScreen() {
  const { t, i18n } = useTranslation();
  const { signIn } = useAuth();
  const config = usePublicConfig().data;
  const auth = config?.auth;
  const emailEnabled = auth?.email_password_enabled ?? true;
  const otpEnabled = auth?.mobile_otp_enabled ?? true;
  // Phase 18 (D6): the console's registration switches close sign-ups per role.
  const advocateOpen = (auth?.advocate_self_registration ?? true) && (config?.app?.registration.advocates ?? true);
  const params = useLocalSearchParams<{ invitation?: string }>();
  const [invitationInput, setInvitationInput] = useState(typeof params.invitation === 'string' ? params.invitation : '');
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const invitation = invitationTokenFrom(invitationInput);
  const verificationRequired = auth?.advocate_verification_required ?? false;
  const minPassword = auth?.password_min_length ?? 8;

  // Advocate sign-up by default; the invited-client form only with an invitation (link opened, or "Invited by your advocate?").
  const [invited, setInvited] = useState(invitationInput !== '');
  const role: RegistrableRole = invited ? 'client' : 'advocate';
  const [choice, setChoice] = useState<Method>('mobile');
  const method: Method = !otpEnabled ? 'email' : !emailEnabled ? 'mobile' : choice;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [enrollment, setEnrollment] = useState('');
  const [council, setCouncil] = useState('');

  const otp = useOtpRequest('register');
  // An invitation matched by email waits for the verified address (#196): go to the invitation screen after signing in.
  const onRegistered = (session: TokenSession) => {
    const waiting = session.invitation && !session.invitation.accepted && invitation;
    setAfterSignIn(waiting ? clientInvitationRoutes.accept(invitation, true) : null);
    return signIn(session);
  };
  const registerEmail = useMutation({ mutationFn: authApi.registerEmail, onSuccess: onRegistered });
  const registerMobile = useMutation({ mutationFn: authApi.registerMobile, onSuccess: onRegistered });
  const active = method === 'email' ? registerEmail : registerMobile;
  const error = active.error ?? (method === 'mobile' ? otp.error : null);
  const errors = fieldErrors(error);
  const message = formError(error, t('auth.genericError'), t('auth.networkError'));

  const common = () => ({
    name,
    role,
    locale: i18n.language,
    enrollment_number: role === 'advocate' ? enrollment.trim() || null : null,
    bar_council: role === 'advocate' ? council.trim() || null : null,
    ...(role === 'client' && invitation ? { invitation_token: invitation } : {}),
  });

  const submit = () => {
    if (role === 'client') {
      const problem =
        invitationInput.trim() === '' ? t('auth.invitation.required') : !invitation ? t('auth.invitation.invalid') : null;
      setInvitationError(problem);
      if (problem) return;
    }
    if (method === 'email') registerEmail.mutate({ ...common(), email, password, password_confirmation: confirmation });
    else if (!otp.sent) otp.send(phone);
    else registerMobile.mutate({ ...common(), phone: otp.sent.phone, code, email: email.trim() || null });
  };

  const switchMode = (next: boolean) => {
    setInvited(next);
    setInvitationError(null);
    otp.reset();
    registerEmail.reset();
    registerMobile.reset();
  };

  const switchMethod = (next: Method) => {
    setChoice(next);
    otp.reset();
    registerEmail.reset();
    registerMobile.reset();
  };

  return (
    <AuthForm
      title={t('auth.registerTitle')}
      description={t('auth.registerSubtitle')}
      testID="register-screen"
      footer={
        <View style={styles.footer}>
          <Text variant="small">{t('auth.haveAccount')}</Text>
          <Link href="/sign-in" asChild>
            <Button variant="ghost" size="sm" title={t('auth.signInLink')} />
          </Link>
        </View>
      }
    >
      {!emailEnabled && !otpEnabled ? (
        <Notice tone="warning" message={t('auth.methodsDisabled')} />
      ) : (
        <View style={styles.form}>
          {!advocateOpen && !invited ? <Notice tone="warning" message={t('auth.advocateOnly.closed')} testID="registration-closed" /> : null}
          {message ? <Notice tone="danger" message={message} /> : null}

          {invited ? (
            <Notice tone="info" title={t('auth.advocateOnly.invitedTitle')} message={t('auth.advocateOnly.invitedBody')} testID="invited-client-notice" />
          ) : (
            <Text variant="small" testID="advocate-only-note">{t('auth.advocateOnly.note')}</Text>
          )}

          {role === 'client' ? (
            <TextField
              label={t('auth.invitation.label')}
              hint={t('auth.invitation.hint')}
              value={invitationInput}
              onChangeText={(value) => {
                setInvitationInput(value);
                setInvitationError(null);
              }}
              error={invitationError ?? errors.invitation_token}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              testID="invitation-field"
            />
          ) : null}

          {emailEnabled && otpEnabled ? (
            <SegmentedControl
              label={t('auth.methodLabel')}
              value={method}
              onChange={switchMethod}
              options={[
                { value: 'mobile', label: t('auth.methodMobile'), icon: Smartphone },
                { value: 'email', label: t('auth.methodEmail'), icon: Mail },
              ]}
            />
          ) : null}

          <TextField label={t('auth.name')} value={name} onChangeText={setName} error={errors.name} autoComplete="name" textContentType="name" />

          {method === 'email' ? (
            <>
              <TextField label={t('auth.email')} value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
              <TextField
                label={t('auth.password')}
                hint={t('auth.passwordHint', { min: minPassword })}
                value={password}
                onChangeText={setPassword}
                error={errors.password}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
              />
              <TextField label={t('auth.passwordConfirm')} value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
            </>
          ) : otp.sent ? (
            <OtpCodeField
              sent={otp.sent}
              length={auth?.otp_length ?? 6}
              code={code}
              onCodeChange={setCode}
              error={errors.code}
              resendIn={otp.resendIn}
              resending={otp.sending}
              onResend={() => otp.send(otp.sent!.phone)}
              onChangeNumber={() => {
                otp.reset();
                registerMobile.reset();
                setCode('');
              }}
            />
          ) : (
            <>
              <TextField label={t('auth.phone')} hint={t('auth.phoneHint')} value={phone} onChangeText={setPhone} error={errors.phone} keyboardType="phone-pad" autoComplete="tel" />
              <TextField label={t('auth.emailOptional')} value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            </>
          )}

          {role === 'advocate' ? (
            <View style={styles.professional}>
              <Text weight="semibold">{t('auth.professionalTitle')}</Text>
              <Text variant="small">{verificationRequired ? t('auth.professionalRequired') : t('auth.professionalOptional')}</Text>
              <TextField label={t('auth.enrollmentNumber')} value={enrollment} onChangeText={setEnrollment} error={errors.enrollment_number} autoCapitalize="characters" />
              <TextField label={t('auth.barCouncil')} value={council} onChangeText={setCouncil} error={errors.bar_council} />
            </View>
          ) : null}

          {advocateOpen || invited ? (
            <Button
              title={method === 'email' ? t('auth.submitRegister') : otp.sent ? t('auth.registerWithCode') : t('auth.sendCode')}
              icon={method === 'mobile' && !otp.sent ? Smartphone : UserPlus}
              loading={active.isPending || otp.sending}
              block
              onPress={submit}
            />
          ) : null}

          {invited && advocateOpen ? (
            <Button variant="ghost" size="sm" title={t('auth.advocateOnly.backToAdvocate')} onPress={() => switchMode(false)} testID="advocate-signup-link" />
          ) : null}
          {!invited ? (
            <Button variant="ghost" size="sm" title={t('auth.advocateOnly.invitedLink')} onPress={() => switchMode(true)} testID="invited-client-link" />
          ) : null}
        </View>
      )}
    </AuthForm>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.md },
  professional: {
    gap: tokens.space.sm + 4,
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.color.border,
  },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: tokens.space.xs },
}));
