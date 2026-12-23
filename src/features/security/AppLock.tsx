/**
 * The lock screen (Phase 15, D7). When the lock is on for this device and someone is signed in,
 * the app is covered on a cold start and when it returns after more than a minute in the
 * background, until the system prompt (biometrics or the device passcode) succeeds. "Sign out"
 * is always offered, so a person whose biometrics fail signs in normally again.
 */
import { Fingerprint, LockKeyhole, LogOut, ScanFace } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useInsets } from '@/lib/safeArea';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { useBranding } from '@/features/branding/context';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { authenticate, biometricMethod, biometricSupport, LOCK_AFTER_BACKGROUND_MS, lockNow, markUnlocked, startLock, useLock, type BiometricKind } from './biometric';

export function AppLock() {
  const { t } = useTranslation();
  const { status, signOut } = useAuth();
  const branding = useBranding();
  const insets = useInsets();
  const { state, enabled } = useLock();
  const [kinds, setKinds] = useState<BiometricKind[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const backgroundAt = useRef<number | null>(null);
  const signedIn = status === 'authenticated';

  // Cold start: is the lock on for this device?
  useEffect(() => startLock(), []);

  // Nobody signed in (no session, or it was refused): nothing to unlock; the person signs in normally.
  useEffect(() => {
    if (status === 'unauthenticated') markUnlocked();
  }, [status]);

  useEffect(() => {
    if (enabled) void biometricSupport().then((support) => setKinds(support.kinds));
  }, [enabled]);

  // Back from the background after the timeout: lock again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background' || next === 'inactive') {
        backgroundAt.current ??= Date.now();
        return;
      }
      if (next === 'active') {
        const since = backgroundAt.current;
        backgroundAt.current = null;
        if (enabled && since !== null && Date.now() - since > LOCK_AFTER_BACKGROUND_MS) lockNow();
      }
    });
    return () => subscription.remove();
  }, [enabled]);

  const unlock = useCallback(async () => {
    setBusy(true);
    setFailed(null);
    const result = await authenticate(t('security.lock.prompt', { app: branding.appName }), t('security.lock.cancel'), t('security.lock.usePasscode'));
    setBusy(false);
    if (result.success) markUnlocked();
    else setFailed(result.error === 'user_cancel' || result.error === 'system_cancel' || result.error === 'app_cancel' ? t('security.lock.cancelled') : t('security.lock.failed'));
  }, [t, branding.appName]);

  const show = signedIn && (state === 'checking' || (state === 'locked' && enabled));

  // Ask straight away when the lock appears.
  useEffect(() => {
    if (signedIn && state === 'locked' && enabled) void Promise.resolve().then(unlock);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per lock
  }, [signedIn, state, enabled]);

  if (!show) return null;
  if (state === 'checking') return <View style={[StyleSheet.absoluteFill, styles.cover]} testID="app-lock-checking" />;

  const method = biometricMethod(kinds);
  const Icon = method === 'faceId' || method === 'face' ? ScanFace : Fingerprint;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.cover, { paddingTop: insets.top + tokens.space.xl, paddingBottom: insets.bottom + tokens.space.lg }]}
      accessibilityViewIsModal
      testID="app-lock"
    >
      <View style={styles.center}>
        <View style={styles.badge}>
          <Icon size={44} color={tokens.color.primary} />
          <View style={styles.lockDot}>
            <LockKeyhole size={14} color={tokens.color.primaryForeground} />
          </View>
        </View>
        <Text variant="title" style={styles.text} accessibilityRole="header">
          {t('security.lock.title', { app: branding.appName })}
        </Text>
        <Text variant="muted" style={styles.text}>
          {t('security.lock.body', { method: t(`security.methods.${method}`) })}
        </Text>
        {failed ? <Notice tone="warning" message={failed} testID="app-lock-error" /> : null}
      </View>
      <View style={styles.actions}>
        <Button title={t('security.lock.unlockWith', { method: t(`security.methods.${method}`) })} icon={Icon} block loading={busy} onPress={() => void unlock()} testID="app-lock-unlock" />
        <Button
          title={t('security.lock.signOut')}
          variant="ghost"
          icon={LogOut}
          block
          onPress={() => {
            markUnlocked();
            void signOut();
          }}
          testID="app-lock-sign-out"
        />
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    cover: { backgroundColor: tokens.color.background, zIndex: 1000, elevation: 1000, paddingHorizontal: tokens.space.lg, justifyContent: 'space-between' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.space.md, maxWidth: 420, width: '100%', alignSelf: 'center' },
    badge: { width: 96, height: 96, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: tokens.color.primarySoft },
    lockDot: {
      position: 'absolute',
      right: 2,
      bottom: 2,
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.color.primary,
      borderWidth: 3,
      borderColor: tokens.color.background,
    },
    text: { textAlign: 'center' },
    actions: { gap: tokens.space.sm, maxWidth: 420, width: '100%', alignSelf: 'center' },
  }),
);
