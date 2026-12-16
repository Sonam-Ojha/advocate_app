import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Stack } from 'expo-router';
import { ChevronRight, KeyRound, LogOut, Monitor, Save, ShieldCheck, Smartphone } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Badge, Button, Card, ConfirmDialog, Notice, ScreenHeader, SkeletonRows, TextField, useToast } from '@/components/ui';
import { accountApi, type DeviceKind, type DeviceSession } from '@/features/auth/api';
import { useAuth } from '@/features/auth/context';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import type { AuthUser } from '@/features/auth/types';
import { PracticeSwitcher } from '@/features/chambers/components';
import { verificationRoutes } from '@/features/verification/routes';
import { DeliveryHistorySection, NotificationPreferencesSection, ReminderSettingsSection } from '@/features/notifications/NotificationSettings';
import { MoreMenu } from '@/features/shell/MoreMenu';
import { roleOf } from '@/features/shell/routes';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';

import { EmailVerification } from './EmailVerification';
import { themedStyles } from '@/theme/themedStyles';

const devicesKey = ['account', 'devices'] as const;

/**
 * The More tab for advocates and clients (owner request 2026-12-16): a grouped menu of categories, the practice switcher
 * for advocates, and sign-out. Profile, password and devices, and notification settings open their own screens.
 */
export function AccountScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  const role = roleOf(user);
  const advocate = user.roles.includes('advocate');

  return (
    <Screen testID="account-screen">
      <ScreenHeader title={t('account.title')} />
      {advocate ? <PracticeSwitcher /> : null}
      {role ? <MoreMenu role={role} user={user} footer={<SignOutSection advocate={advocate} compact />} /> : null}
    </Screen>
  );
}

/** Profile, language and (advocates) the professional details. */
export function ProfileSettingsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Screen testID="profile-settings-screen">
      <Stack.Screen options={{ title: t('account.profileTitle') }} />
      <ProfileSection key={`profile-${user.uuid}`} user={user} />
      {user.roles.includes('advocate') ? <AdvocateSection key={`advocate-${user.uuid}`} user={user} /> : null}
    </Screen>
  );
}

/** Password and the signed-in devices and sessions. */
export function SignInSettingsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Screen testID="sign-in-settings-screen">
      <Stack.Screen options={{ title: t('shell.more.items.signIn') }} />
      <PasswordSection user={user} />
      <DevicesSection advocate={user.roles.includes('advocate')} />
      <SignOutSection advocate={user.roles.includes('advocate')} />
    </Screen>
  );
}

/** Which notifications arrive where, hearing reminders (advocates) and what was sent. */
export function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Screen testID="notification-settings-screen">
      <Stack.Screen options={{ title: t('shell.more.items.notificationSettings') }} />
      <NotificationPreferencesSection />
      {user.roles.includes('advocate') ? <ReminderSettingsSection /> : null}
      <DeliveryHistorySection />
    </Screen>
  );
}

function Section({ title, description, children, testID }: { title: string; description?: string; children: ReactNode; testID?: string }) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.sectionHeader}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {description ? <Text variant="small">{description}</Text> : null}
      </View>
      {children}
    </Card>
  );
}

function useFeedback(error: unknown) {
  const { t } = useTranslation();
  return { errors: fieldErrors(error), message: formError(error, t('auth.genericError'), t('auth.networkError')) };
}






function ProfileSection({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? '');
  const save = useMutation({ mutationFn: accountApi.updateProfile, onSuccess: setUser });
  const { errors, message } = useFeedback(save.error);

  return (
    <Section title={t('account.profileTitle')} description={t('account.profileDescription')} testID="profile-section">
      <View style={styles.identity}>
        <Avatar name={user.name} size={48} />
        <View style={styles.identityText}>
          <Text weight="semibold">{user.name}</Text>
          <Text variant="small">{user.roles.map((role) => t(`roles.${role}`)).join(', ')}</Text>
        </View>
      </View>
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess ? <Notice tone="success" message={t('account.saved')} /> : null}
      <TextField label={t('account.name')} value={name} onChangeText={setName} error={errors.name} autoComplete="name" />
      <TextField
        label={t('account.email')}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        hint={user.email ? (user.email_verified_at ? t('account.verified') : t('account.notVerified')) : undefined}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <EmailVerification key={`email-${user.email ?? ''}`} user={user} />
      <View style={styles.readOnly}>
        <Text variant="label">{t('account.phone')}</Text>
        <View style={styles.inline}>
          <Text>{user.phone ?? t('account.notSet')}</Text>
          {user.phone ? (
            <Badge label={user.phone_verified_at ? t('account.verified') : t('account.notVerified')} tone={user.phone_verified_at ? 'success' : 'neutral'} />
          ) : null}
        </View>
        <Text variant="small">{t('account.phoneNote')}</Text>
      </View>
      <Button title={t('account.save')} icon={Save} loading={save.isPending} onPress={() => save.mutate({ name, email: email.trim() || null })} />
      <View style={styles.divider} />
      <LanguageSwitcher />
      <Text variant="small">{t('account.languageHint')}</Text>
    </Section>
  );
}

function AdvocateSection({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const profile = user.advocate_profile;
  const [enrollment, setEnrollment] = useState(profile?.enrollment_number ?? '');
  const [council, setCouncil] = useState(profile?.bar_council ?? '');
  const status = profile?.verification_status ?? 'unverified';
  const save = useMutation({ mutationFn: accountApi.updateAdvocateProfile, onSuccess: setUser });
  const { errors, message } = useFeedback(save.error);

  return (
    <Section title={t('account.advocateTitle')} description={t('account.advocateDescription')} testID="advocate-section">
      <View style={styles.inline}>
        <Text variant="label">{t('account.verification')}:</Text>
        <Badge
          label={t(`account.verificationStatus.${status}`)}
          tone={status === 'verified' ? 'success' : status === 'pending' ? 'warning' : 'neutral'}
          testID="verification-status"
        />
      </View>
      <Link href={verificationRoutes.home} asChild>
        <Button title={t('verification.open')} variant="secondary" size="sm" icon={ShieldCheck} iconRight={ChevronRight} testID="open-verification" />
      </Link>
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess ? <Notice tone="success" message={t('account.saved')} /> : null}
      <TextField label={t('account.enrollmentNumber')} value={enrollment} onChangeText={setEnrollment} error={errors.enrollment_number} autoCapitalize="characters" />
      <TextField label={t('account.barCouncil')} value={council} onChangeText={setCouncil} error={errors.bar_council} />
      <Button
        title={t('account.save')}
        icon={Save}
        loading={save.isPending}
        onPress={() => save.mutate({ enrollment_number: enrollment.trim() || null, bar_council: council.trim() || null })}
      />
    </Section>
  );
}

function PasswordSection({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const queryClient = useQueryClient();
  const minPassword = usePublicConfig().data?.auth?.password_min_length ?? 8;
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const save = useMutation({
    mutationFn: accountApi.updatePassword,
    onSuccess: (updated) => {
      setUser(updated);
      setCurrent('');
      setPassword('');
      setConfirmation('');
      void queryClient.invalidateQueries({ queryKey: devicesKey });
    },
  });
  const { errors, message } = useFeedback(save.error);
  const description = user.has_password ? t('account.passwordDescription', { min: minPassword }) : t('account.setPasswordDescription');

  return (
    <Section title={t('account.passwordTitle')} description={description} testID="password-section">
      {!user.email ? (
        <Notice message={t('account.passwordNeedsEmail')} />
      ) : (
        <>
          {message ? <Notice tone="danger" message={message} /> : null}
          {save.isSuccess ? <Notice tone="success" message={t('account.passwordSaved')} /> : null}
          {user.has_password ? (
            <TextField
              label={t('account.currentPassword')}
              value={current}
              onChangeText={setCurrent}
              error={errors.current_password}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
            />
          ) : null}
          <TextField
            label={t('account.newPassword')}
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <TextField label={t('account.confirmPassword')} value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
          <Button
            title={user.has_password ? t('account.updatePassword') : t('account.setPassword')}
            icon={KeyRound}
            loading={save.isPending}
            onPress={() =>
              save.mutate({ current_password: user.has_password ? current : undefined, password, password_confirmation: confirmation })
            }
          />
        </>
      )}
    </Section>
  );
}

/**
 * Signed-in devices (Phase 19, D3): app sign-ins and, for advocates, website sessions. Clients cannot use the website, so they see
 * app sign-ins only and no website wording. Ending one asks first; an app sign-in ends through `account/devices/{id}`, a website
 * session through `account/sessions/{uuid}`.
 */
function DevicesSection({ advocate }: { advocate: boolean }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const devices = useQuery({ queryKey: devicesKey, queryFn: accountApi.devices });
  const [confirming, setConfirming] = useState<DeviceSession | null>(null);
  const end = useMutation({
    mutationFn: (device: DeviceSession) => (kindOf(device) === 'web' ? accountApi.endWebSession(device.id) : accountApi.revokeDevice(device.id)),
    onSuccess: (_, device) => {
      setConfirming(null);
      toast.show({ message: kindOf(device) === 'web' ? t('account.webSessionEnded') : t('account.deviceSignedOut'), tone: 'success' });
    },
    onError: () => {
      setConfirming(null);
      toast.show({ message: t('account.endFailed'), tone: 'danger' });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: devicesKey }),
  });
  const format = (iso: string) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  // Clients have no website sessions (the server returns none); never show one to them.
  const items = (devices.data ?? []).filter((device) => advocate || kindOf(device) === 'app');

  return (
    <Section
      title={advocate ? t('account.devicesTitleAll') : t('account.devicesTitle')}
      description={advocate ? t('account.devicesDescriptionAll') : t('account.devicesDescription')}
      testID="devices-section"
    >
      {devices.isPending ? (
        <SkeletonRows rows={2} columns={2} testID="devices-loading" />
      ) : devices.isError ? (
        <Notice tone="danger" message={t('account.devicesError')} />
      ) : items.length === 0 ? (
        <Text variant="small">{advocate ? t('account.noDevicesAll') : t('account.noDevices')}</Text>
      ) : (
        items.map((device) => {
          const web = kindOf(device) === 'web';
          const Icon = web ? Monitor : Smartphone;
          return (
            <View key={`${kindOf(device)}-${device.id}`} style={styles.device} testID={`device-${kindOf(device)}-${device.id}`}>
              <Icon size={20} color={tokens.color.muted} />
              <View style={styles.deviceText}>
                <View style={styles.inline}>
                  <Text weight="medium" numberOfLines={1}>
                    {device.name}
                  </Text>
                  {device.current ? <Badge label={t('account.thisDevice')} tone="primary" /> : null}
                </View>
                <Text variant="caption">{web ? t('account.kindWeb') : t('account.kindApp')}</Text>
                {web && device.network ? <Text variant="small">{t('account.network', { network: device.network })}</Text> : null}
                <Text variant="small">
                  {device.last_used_at ? t('account.lastUsed', { date: format(device.last_used_at) }) : t('account.neverUsed')}
                </Text>
              </View>
              {device.current ? null : (
                <Button
                  variant="secondary"
                  size="sm"
                  title={t('account.signOutDevice')}
                  accessibilityLabel={t('account.signOutDeviceLabel', { name: device.name })}
                  loading={end.isPending && end.variables?.id === device.id && kindOf(end.variables) === kindOf(device)}
                  onPress={() => setConfirming(device)}
                  testID={`end-${kindOf(device)}-${device.id}`}
                />
              )}
            </View>
          );
        })
      )}
      <ConfirmDialog
        visible={confirming !== null}
        title={t('account.endTitle', { name: confirming?.name ?? '' })}
        message={confirming && kindOf(confirming) === 'web' ? t('account.endWebMessage') : t('account.endAppMessage')}
        confirmLabel={t('account.signOutDevice')}
        destructive
        loading={end.isPending}
        onConfirm={() => {
          if (confirming) end.mutate(confirming);
        }}
        onCancel={() => setConfirming(null)}
        testID="end-device-dialog"
      />
    </Section>
  );
}

/** A device without `kind` (an answer from before Phase 19) is an app sign-in. */
function kindOf(device: DeviceSession): DeviceKind {
  return device.kind === 'web' ? 'web' : 'app';
}

/** Sign out; `compact` (the More menu) shows only "Sign out", the full one also signs out everywhere. */
function SignOutSection({ advocate, compact = false }: { advocate: boolean; compact?: boolean }) {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const [pending, setPending] = useState<'here' | 'everywhere' | null>(null);

  const run = (everywhere: boolean) => {
    setPending(everywhere ? 'everywhere' : 'here');
    void signOut({ everywhere });
  };

  if (compact) {
    return (
      <Button variant="secondary" icon={LogOut} title={t('account.signOut')} loading={pending === 'here'} disabled={pending !== null} onPress={() => run(false)} testID="more-sign-out" />
    );
  }

  return (
    <Section title={t('account.sessionTitle')} description={advocate ? t('account.sessionDescriptionAll') : t('account.sessionDescription')}>
      <View style={styles.inline}>
        <Button variant="secondary" icon={LogOut} title={t('account.signOut')} loading={pending === 'here'} disabled={pending !== null} onPress={() => run(false)} />
        <Button variant="danger" icon={LogOut} title={t('account.signOutEverywhere')} loading={pending === 'everywhere'} disabled={pending !== null} onPress={() => run(true)} />
      </View>
      <Text variant="small" testID="sign-out-everywhere-note">
        {advocate ? t('account.signOutEverywhereNoteAll') : t('account.signOutEverywhereNote')}
      </Text>
    </Section>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  sectionHeader: { gap: tokens.space.xxs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  identityText: { flex: 1, gap: tokens.space.xxs },
  readOnly: { gap: tokens.space.xs + 2 },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: tokens.color.border },
  device: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  deviceText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
}));
