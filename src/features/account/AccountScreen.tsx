import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { Building2, ChevronRight, CreditCard, IndianRupee, KeyRound, LogOut, Monitor, Save, ShieldCheck, Smartphone, Sparkles, UsersRound } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Badge, Button, Card, ConfirmDialog, Notice, ScreenHeader, SkeletonRows, TextField, useToast } from '@/components/ui';
import { aiRoutes } from '@/features/ai/routes';
import { accountApi, type DeviceKind, type DeviceSession } from '@/features/auth/api';
import { featureState } from '@/features/auth/featureAccess';
import { useAuth } from '@/features/auth/context';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import type { AuthUser } from '@/features/auth/types';
import { PracticeSwitcher } from '@/features/chambers/components';
import { useMyChamberInvitations } from '@/features/chambers/queries';
import { AccessBadge } from '@/features/billing/components';
import { useSubscriptionAccess } from '@/features/billing/queries';
import { billingRoutes } from '@/features/billing/routes';
import { chamberRoutes } from '@/features/chambers/routes';
import { financeRoutes } from '@/features/finance/routes';
import { networkRoutes } from '@/features/network/routes';
import { verificationRoutes } from '@/features/verification/routes';
import { DeliveryHistorySection, NotificationPreferencesSection, ReminderSettingsSection } from '@/features/notifications/NotificationSettings';
import { AccountLinks } from '@/features/shell/AccountLinks';
import { MoreLinks } from '@/features/shell/MoreLinks';
import { roleOf } from '@/features/shell/routes';
import { usePublicConfig } from '@/features/system/queries';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { EmailVerification } from './EmailVerification';
import { FeatureNotice } from './FeatureNotice';
import { themedStyles } from '@/theme/themedStyles';

const devicesKey = ['account', 'devices'] as const;
/** Advocates may use the Legal AI assistant (Phase 09). */
const AI_PERMISSION = 'ai.assistant.use';

/**
 * Settings tab for advocates and clients: profile (with email verification), language, notifications (and hearing
 * reminders, chambers and the Legal AI assistant for advocates), password, devices, sign-out.
 */
export function AccountScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const layout = useDeviceLayout();
  if (!user) return null;
  const twoColumn = layout.columns > 1;
  const role = roleOf(user);

  return (
    <Screen testID="account-screen">
      <ScreenHeader title={t('account.title')} description={t('account.description')} />
      {role ? <MoreLinks role={role} /> : null}
      {role ? <AccountLinks role={role} /> : null}
      <View style={[styles.columns, twoColumn && styles.row]}>
        <View style={[styles.column, twoColumn && styles.half]}>
          <ProfileSection key={`profile-${user.uuid}`} user={user} />
          {user.roles.includes('advocate') ? <AdvocateSection key={`advocate-${user.uuid}`} user={user} /> : null}
          {user.roles.includes('advocate') ? <ChambersSection /> : null}
          {user.roles.includes('advocate') && user.permissions.includes(AI_PERMISSION) ? <LegalAiSection user={user} /> : null}
          {user.roles.includes('advocate') ? <NetworkSection user={user} /> : null}
          {user.roles.includes('advocate') ? <FinanceSection /> : null}
          {user.roles.includes('advocate') ? <SubscriptionSection /> : null}
          <NotificationPreferencesSection />
          {user.roles.includes('advocate') ? <ReminderSettingsSection /> : null}
        </View>
        <View style={[styles.column, twoColumn && styles.half]}>
          <PasswordSection user={user} />
          <DeliveryHistorySection />
          <DevicesSection advocate={user.roles.includes('advocate')} />
          <SignOutSection advocate={user.roles.includes('advocate')} />
        </View>
      </View>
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

/** Advocates: which practice they work in, and the way to their chambers (Phase 08). */
function ChambersSection() {
  const { t } = useTranslation();
  const invitations = useMyChamberInvitations();
  const pending = invitations.data?.items.length ?? 0;
  return (
    <>
      <PracticeSwitcher />
      <Section title={t('chambers.settings.title')} description={t('chambers.settings.description')} testID="chambers-section">
        {pending > 0 ? <Badge tone="warning" label={t('chambers.settings.pending', { count: pending })} testID="pending-chamber-invitations" /> : null}
        <Link href={chamberRoutes.home} asChild>
          <Button title={t('chambers.settings.open')} variant="secondary" icon={Building2} iconRight={ChevronRight} testID="open-chambers" />
        </Link>
      </Section>
    </>
  );
}

/** Advocates: the way to the Legal AI assistant (Phase 09). */
function LegalAiSection({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const feature = featureState(user, 'ai_assistant');
  return (
    <Section title={t('ai.settings.title')} description={t('ai.settings.description')} testID="legal-ai-section">
      {feature.enabled ? (
        <Link href={aiRoutes.home} asChild>
          <Button title={t('ai.settings.open')} variant="secondary" icon={Sparkles} iconRight={ChevronRight} testID="open-legal-ai" />
        </Link>
      ) : (
        <FeatureNotice reason={feature.reason} advocate feature="ai_assistant" testID="legal-ai-unavailable" />
      )}
    </Section>
  );
}

/** Advocates: the advocate network and case referrals (Phase 13). */
function NetworkSection({ user }: { user: AuthUser }) {
  const { t } = useTranslation();
  const feature = featureState(user, 'network');
  return (
    <Section title={t('network.settings.title')} description={t('network.settings.description')} testID="network-section">
      {feature.enabled ? (
        <Link href={networkRoutes.home} asChild>
          <Button title={t('network.settings.open')} variant="secondary" icon={UsersRound} iconRight={ChevronRight} testID="open-network" />
        </Link>
      ) : (
        <FeatureNotice reason={feature.reason} advocate feature="network" testID="network-unavailable" />
      )}
    </Section>
  );
}

/** Advocates: client fees, payments, income and expenses of the selected practice (Phase 13). */
function FinanceSection() {
  const { t } = useTranslation();
  return (
    <Section title={t('finance.settings.accountTitle')} description={t('finance.settings.accountDescription')} testID="finance-section">
      <Link href={financeRoutes.home} asChild>
        <Button title={t('finance.settings.open')} variant="secondary" icon={IndianRupee} iconRight={ChevronRight} testID="open-finance" />
      </Link>
    </Section>
  );
}

/** Advocates: where their subscription stands, and the way to plans, payments and invoices (Phase 11). */
function SubscriptionSection() {
  const { t } = useTranslation();
  const { access } = useSubscriptionAccess();
  return (
    <Section title={t('billing.settings.title')} description={t('billing.settings.description')} testID="subscription-section">
      {access ? <AccessBadge access={access} /> : null}
      <Link href={billingRoutes.home} asChild>
        <Button title={t('billing.settings.open')} variant="secondary" icon={CreditCard} iconRight={ChevronRight} testID="open-subscription" />
      </Link>
    </Section>
  );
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

function SignOutSection({ advocate }: { advocate: boolean }) {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const [pending, setPending] = useState<'here' | 'everywhere' | null>(null);

  const run = (everywhere: boolean) => {
    setPending(everywhere ? 'everywhere' : 'here');
    void signOut({ everywhere });
  };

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
  columns: { gap: tokens.space.md },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { gap: tokens.space.md },
  half: { flex: 1, minWidth: 0 },
  sectionHeader: { gap: tokens.space.xxs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  identityText: { flex: 1, gap: tokens.space.xxs },
  readOnly: { gap: tokens.space.xs + 2 },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: tokens.color.border },
  device: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  deviceText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
}));
