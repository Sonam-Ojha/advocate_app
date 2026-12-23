import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Stack } from 'expo-router';
import { BadgeCheck, KeyRound, LogOut, Mail, Monitor, Phone, Save, Scale, ShieldCheck, Smartphone, UserRound, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Badge, Button, Card, ConfirmDialog, IconTile, Notice, ScreenHeader, SkeletonRows, TextField, useToast, type Tone } from '@/components/ui';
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
 * The More tab for advocates and clients (owner request 2026-12-16): a grouped menu of categories and the practice switcher
 * for advocates (sign-out is in the side menu). Profile, password and devices, and notification settings open their own screens.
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
      {/* No sign-out here: it is in the side menu, and "Sign out everywhere" in Password and devices (owner request 2026-12-22). */}
      {role ? <MoreMenu role={role} user={user} /> : null}
    </Screen>
  );
}

/**
 * Profile (opened from the side menu; redesigned 2026-12-23): who you are at the top, then personal details and
 * (advocates) the professional details, each a card with an icon. The language is in More → Display only.
 */
export function ProfileSettingsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Screen testID="profile-settings-screen">
      <Stack.Screen options={{ title: t('account.profileTitle') }} />
      <ProfileHero user={user} />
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

/** A settings card (profile, password and devices): an icon, a title and an optional badge, no description. */
function Group({ icon, tone = 'primary', title, badge, children, testID }: { icon: LucideIcon; tone?: Tone; title: string; badge?: ReactNode; children: ReactNode; testID?: string }) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.groupHeader}>
        <IconTile icon={icon} tone={tone} />
        <Text variant="heading" accessibilityRole="header" style={styles.groupTitle} numberOfLines={1}>
          {title}
        </Text>
        {badge ? <View>{badge}</View> : null}
      </View>
      {children}
    </Card>
  );
}

function useFeedback(error: unknown) {
  const { t } = useTranslation();
  return { errors: fieldErrors(error), message: formError(error, t('auth.genericError'), t('auth.networkError')) };
}

/** Avatar, name, roles and how to reach you, each with whether it is verified (the mobile number cannot be changed here). */
function ProfileHero({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  return (
    <Card padding="lg" testID="profile-hero">
      <View style={styles.hero}>
        <Avatar name={user.name} size={64} />
        <View style={styles.heroText}>
          <Text variant="title" numberOfLines={2}>
            {user.name}
          </Text>
          <View style={styles.inline}>
            {user.roles.map((role) => (
              <Badge key={role} label={t(`roles.${role}`)} tone="primary" />
            ))}
          </View>
        </View>
      </View>
      <View style={styles.contacts}>
        {user.phone ? <ContactRow icon={Phone} value={user.phone} verified={Boolean(user.phone_verified_at)} testID="profile-phone" /> : null}
        {user.email ? <ContactRow icon={Mail} value={user.email} verified={Boolean(user.email_verified_at)} testID="profile-email" /> : null}
      </View>
    </Card>
  );
}

function ContactRow({ icon: Icon, value, verified, testID }: { icon: LucideIcon; value: string; verified: boolean; testID: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.contact} testID={testID}>
      <Icon size={16} color={tokens.color.muted} />
      <Text variant="small" numberOfLines={1} style={styles.contactValue}>
        {value}
      </Text>
      <Badge
        label={verified ? t('account.verified') : t('account.notVerified')}
        tone={verified ? 'success' : 'warning'}
        icon={verified ? BadgeCheck : undefined}
        style={styles.center}
      />
    </View>
  );
}

function ProfileSection({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? '');
  const save = useMutation({ mutationFn: accountApi.updateProfile, onSuccess: setUser });
  const { errors, message } = useFeedback(save.error);
  const changed = name.trim() !== user.name || (email.trim() || null) !== (user.email ?? null);

  return (
    <Group icon={UserRound} title={t('account.personalTitle')} testID="profile-section">
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess && !changed ? <Notice tone="success" message={t('account.saved')} /> : null}
      <TextField label={t('account.name')} value={name} onChangeText={setName} error={errors.name} autoComplete="name" />
      <TextField
        label={t('account.email')}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <EmailVerification key={`email-${user.email ?? ''}`} user={user} />
      <Button
        title={t('account.save')}
        icon={Save}
        block
        disabled={!changed}
        loading={save.isPending}
        onPress={() => save.mutate({ name, email: email.trim() || null })}
        testID="profile-save"
      />
    </Group>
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
  const changed = enrollment.trim() !== (profile?.enrollment_number ?? '') || council.trim() !== (profile?.bar_council ?? '');

  return (
    <Group
      icon={Scale}
      tone="warning"
      title={t('account.advocateTitle')}
      badge={
        <Badge
          label={t(`account.verificationStatus.${status}`)}
          tone={status === 'verified' ? 'success' : status === 'pending' ? 'warning' : 'neutral'}
          testID="verification-status"
        />
      }
      testID="advocate-section"
    >
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess && !changed ? <Notice tone="success" message={t('account.saved')} /> : null}
      <TextField label={t('account.enrollmentNumber')} value={enrollment} onChangeText={setEnrollment} error={errors.enrollment_number} autoCapitalize="characters" />
      <TextField label={t('account.barCouncil')} value={council} onChangeText={setCouncil} error={errors.bar_council} />
      <View style={styles.actions}>
        <Link href={verificationRoutes.home} asChild>
          <Button title={t('verification.open')} variant="secondary" icon={ShieldCheck} style={styles.action} testID="open-verification" />
        </Link>
        <Button
          title={t('account.save')}
          icon={Save}
          disabled={!changed}
          loading={save.isPending}
          onPress={() => save.mutate({ enrollment_number: enrollment.trim() || null, bar_council: council.trim() || null })}
          style={styles.action}
          testID="advocate-save"
        />
      </View>
    </Group>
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
  const hint = user.has_password ? t('account.passwordDescription', { min: minPassword }) : t('account.setPasswordDescription');

  return (
    <Group
      icon={KeyRound}
      title={t('account.passwordTitle')}
      badge={<Badge label={user.has_password ? t('account.passwordIsSet') : t('account.notSet')} tone={user.has_password ? 'success' : 'neutral'} />}
      testID="password-section"
    >
      {!user.email ? (
        <Notice message={t('account.passwordNeedsEmail')} />
      ) : (
        <>
          <Text variant="small">{hint}</Text>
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
            block
            loading={save.isPending}
            onPress={() =>
              save.mutate({ current_password: user.has_password ? current : undefined, password, password_confirmation: confirmation })
            }
          />
        </>
      )}
    </Group>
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
    <Group
      icon={ShieldCheck}
      title={advocate ? t('account.devicesTitleAll') : t('account.devicesTitle')}
      badge={items.length > 0 ? <Badge label={String(items.length)} tone="primary" /> : null}
      testID="devices-section"
    >
      {devices.isPending ? (
        <SkeletonRows rows={2} columns={2} testID="devices-loading" />
      ) : devices.isError ? (
        <Notice tone="danger" message={t('account.devicesError')} />
      ) : items.length === 0 ? (
        <Text variant="small">{advocate ? t('account.noDevicesAll') : t('account.noDevices')}</Text>
      ) : (
        <View style={styles.deviceList}>
          {items.map((device, index) => {
            const web = kindOf(device) === 'web';
            return (
              <View
                key={`${kindOf(device)}-${device.id}`}
                style={[styles.device, index > 0 && styles.deviceDivider]}
                testID={`device-${kindOf(device)}-${device.id}`}
              >
                <IconTile icon={web ? Monitor : Smartphone} tone={device.current ? 'primary' : 'neutral'} />
                <View style={styles.deviceText}>
                  <View style={styles.inline}>
                    <Text weight="semibold" numberOfLines={1} style={styles.deviceName}>
                      {device.name}
                    </Text>
                    {device.current ? <Badge label={t('account.thisDevice')} tone="success" /> : null}
                  </View>
                  <View style={styles.meta}>
                    <Text variant="caption">{web ? t('account.kindWeb') : t('account.kindApp')}</Text>
                    <Text variant="caption">·</Text>
                    <Text variant="caption">
                      {device.last_used_at ? t('account.lastUsed', { date: format(device.last_used_at) }) : t('account.neverUsed')}
                    </Text>
                  </View>
                  {web && device.network ? <Text variant="caption">{t('account.network', { network: device.network })}</Text> : null}
                </View>
                {device.current ? null : (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={LogOut}
                    title={t('account.signOutDevice')}
                    accessibilityLabel={t('account.signOutDeviceLabel', { name: device.name })}
                    loading={end.isPending && end.variables?.id === device.id && kindOf(end.variables) === kindOf(device)}
                    onPress={() => setConfirming(device)}
                    testID={`end-${kindOf(device)}-${device.id}`}
                  />
                )}
              </View>
            );
          })}
        </View>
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
    </Group>
  );
}

/** A device without `kind` (an answer from before Phase 19) is an app sign-in. */
function kindOf(device: DeviceSession): DeviceKind {
  return device.kind === 'web' ? 'web' : 'app';
}

/** Sign out here or everywhere (Password and devices). */
function SignOutSection({ advocate }: { advocate: boolean }) {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const [pending, setPending] = useState<'here' | 'everywhere' | null>(null);

  const run = (everywhere: boolean) => {
    setPending(everywhere ? 'everywhere' : 'here');
    void signOut({ everywhere });
  };

  return (
    <Group icon={LogOut} tone="danger" title={t('account.sessionTitle')}>
      <Button variant="secondary" icon={LogOut} block title={t('account.signOut')} loading={pending === 'here'} disabled={pending !== null} onPress={() => run(false)} />
      <Button variant="danger" icon={LogOut} block title={t('account.signOutEverywhere')} loading={pending === 'everywhere'} disabled={pending !== null} onPress={() => run(true)} />
      <Text variant="caption" style={styles.note} testID="sign-out-everywhere-note">
        {advocate ? t('account.signOutEverywhereNoteAll') : t('account.signOutEverywhereNote')}
      </Text>
    </Group>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
  heroText: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  contacts: { gap: tokens.space.sm, paddingTop: tokens.space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  contact: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  contactValue: { flex: 1, minWidth: 0 },
  center: { alignSelf: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  action: { flexGrow: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.sm },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  groupTitle: { flex: 1 },
  deviceList: { gap: 0 },
  device: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, paddingVertical: tokens.space.sm + 2 },
  deviceDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  deviceText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
  deviceName: { flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: tokens.space.xs },
  note: { textAlign: 'center' },
}));
