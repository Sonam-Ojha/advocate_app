import { useMutation } from '@tanstack/react-query';
import { Link, useLocalSearchParams } from 'expo-router';
import { Briefcase, Mail, Smartphone, UserPlus, UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

type Method = 'mobile' | 'email';

const ROLE_OPTIONS = [
  { value: 'advocate' as const, labelKey: 'auth.roleAdvocate', hintKey: 'auth.roleAdvocateHint', icon: Briefcase },
  { value: 'client' as const, labelKey: 'auth.roleClient', hintKey: 'auth.roleClientHint', icon: UserRound },
];

/**
 * Advocate / client self-registration. Advocates start immediately; verification is optional.
 * Phase 18 (KNOWN_ISSUES #186): a client may paste their advocate's invitation link (or open `/register?invitation=TOKEN`); the
 * server checks it and accepts it with the registration. With an invitation a client can register while client sign-up is closed.
 */
export default function RegisterScreen() {
  const { t, i18n } = useTranslation();
  const { signIn } = useAuth();
  const layout = useDeviceLayout();
  const config = usePublicConfig().data;
  const auth = config?.auth;
  const emailEnabled = auth?.email_password_enabled ?? true;
  const otpEnabled = auth?.mobile_otp_enabled ?? true;
  // Phase 18 (D6): the console's registration switches close sign-ups per role.
  const advocateOpen = (auth?.advocate_self_registration ?? true) && (config?.app?.registration.advocates ?? true);
  const clientOpen = config?.app?.registration.clients ?? true;
  const params = useLocalSearchParams<{ invitation?: string }>();
  const [invitationInput, setInvitationInput] = useState(typeof params.invitation === 'string' ? params.invitation : '');
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const invitation = invitationTokenFrom(invitationInput);
  const verificationRequired = auth?.advocate_verification_required ?? false;
  const minPassword = auth?.password_min_length ?? 8;

  // The client role is always offered: with client sign-up closed it needs an invitation link.
  const [chosenRole, setRole] = useState<RegistrableRole>(!advocateOpen || invitationInput !== '' ? 'client' : 'advocate');
  const role: RegistrableRole = !advocateOpen ? 'client' : chosenRole;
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
        invitationInput.trim() !== '' && !invitation ? t('auth.invitation.invalid') : !clientOpen && !invitation ? t('auth.invitation.required') : null;
      setInvitationError(problem);
      if (problem) return;
    }
    if (method === 'email') registerEmail.mutate({ ...common(), email, password, password_confirmation: confirmation });
    else if (!otp.sent) otp.send(phone);
    else registerMobile.mutate({ ...common(), phone: otp.sent.phone, code, email: email.trim() || null });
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
          {!advocateOpen && !clientOpen ? <Notice tone="warning" message={t('auth.registrationClosed.all')} testID="registration-closed" /> : null}
          {message ? <Notice tone="danger" message={message} /> : null}

          <View style={styles.fieldset}>
            <Text variant="label">{t('auth.roleLabel')}</Text>
            <View style={[styles.roles, layout.width >= 480 && styles.rolesRow]} accessibilityRole="radiogroup" accessibilityLabel={t('auth.roleLabel')}>
              {ROLE_OPTIONS.filter((option) => option.value === 'client' || advocateOpen).map((option) => {
                const selected = role === option.value;
                const Icon = option.icon;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={t(option.labelKey)}
                    accessibilityHint={t(option.hintKey)}
                    accessibilityState={{ checked: selected, selected }}
                    onPress={() => setRole(option.value)}
                    style={[styles.role, selected && styles.roleSelected]}
                  >
                    <Icon size={20} color={selected ? tokens.color.primary : tokens.color.muted} />
                    <View style={styles.roleText}>
                      <Text weight="semibold">{t(option.labelKey)}</Text>
                      <Text variant="small">{t(option.hintKey)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {!advocateOpen && clientOpen ? <Text variant="small">{t('auth.advocateRegistrationClosed')}</Text> : null}
            {!clientOpen && advocateOpen ? <Text variant="small">{t('auth.registrationClosed.clients')}</Text> : null}
          </View>

          {role === 'client' ? (
            <TextField
              label={t('auth.invitation.label')}
              hint={clientOpen ? t('auth.invitation.hintOptional') : t('auth.invitation.hint')}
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

          <Button
            title={method === 'email' ? t('auth.submitRegister') : otp.sent ? t('auth.registerWithCode') : t('auth.sendCode')}
            icon={method === 'mobile' && !otp.sent ? Smartphone : UserPlus}
            loading={active.isPending || otp.sending}
            block
            onPress={submit}
          />
        </View>
      )}
    </AuthForm>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  form: { gap: tokens.space.md },
  fieldset: { gap: tokens.space.sm },
  roles: { gap: tokens.space.sm },
  rolesRow: { flexDirection: 'row' },
  role: {
    flex: 1,
    flexDirection: 'row',
    gap: tokens.space.sm + 4,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.surface,
  },
  roleSelected: { borderColor: tokens.color.primary, backgroundColor: tokens.color.primarySoft },
  roleText: { flex: 1, gap: tokens.space.xxs },
  professional: {
    gap: tokens.space.sm + 4,
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.color.border,
  },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: tokens.space.xs },
}));
