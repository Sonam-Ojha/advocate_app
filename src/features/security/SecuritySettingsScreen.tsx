/**
 * App lock settings (Phase 15, D7): turn biometric unlock on or off for this device. Both need a
 * successful check first. Says so when the device has no sensor, nothing enrolled, or when the app
 * runs in a browser.
 *
 * Named the way the device names it: Face ID / Touch ID on iPhone, face unlock / fingerprint on Android.
 * Layout: a header (the method's icon, its name, On / Off) and one card with the switch.
 */
import { Stack } from 'expo-router';
import { Check, Fingerprint, ScanFace } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Card, Notice, Switch, useToast } from '@/components/ui';
import { useBranding } from '@/features/branding/context';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { authenticate, biometricMethod, biometricSupport, isLockEnabled, setLockEnabled, type BiometricSupport } from './biometric';

export function SecuritySettingsScreen() {
  const { t } = useTranslation();
  const { appName } = useBranding();
  const layout = useDeviceLayout();
  const toast = useToast();
  const [support, setSupport] = useState<BiometricSupport | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([biometricSupport(), isLockEnabled()]).then(([s, on]) => {
      if (!active) return;
      setSupport(s);
      setEnabled(on);
    });
    return () => {
      active = false;
    };
  }, []);

  const change = async (next: boolean) => {
    setBusy(true);
    const result = await authenticate(t(next ? 'security.settings.confirmOn' : 'security.settings.confirmOff', { app: appName }), t('security.lock.cancel'), t('security.lock.usePasscode'));
    if (result.success) {
      await setLockEnabled(next);
      setEnabled(next);
      toast.show({ message: t(next ? 'security.settings.turnedOn' : 'security.settings.turnedOff'), tone: 'success' });
    } else {
      toast.show({ message: t('security.settings.notChanged'), tone: 'warning' });
    }
    setBusy(false);
  };

  const method = biometricMethod(support?.kinds ?? []);
  const name = t(`security.methods.${method}`);
  const Icon = method === 'fingerprint' || method === 'touchId' ? Fingerprint : ScanFace;
  const available = Boolean(support?.available);
  const c = tokens.color;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']} testID="security-screen">
      <Stack.Screen options={{ title: t('security.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          <View style={styles.hero} testID="security-lock">
            <View style={[styles.halo, enabled && styles.haloOn]}>
              <View style={[styles.circle, enabled && styles.circleOn]}>
                <Icon size={44} color={available || enabled ? c.primary : c.muted} />
              </View>
              {enabled ? (
                <View style={styles.tick}>
                  <Check size={14} strokeWidth={3} color={c.primaryForeground} />
                </View>
              ) : null}
            </View>
            <Text variant="title" accessibilityRole="header" style={styles.center}>
              {name}
            </Text>
            <View style={styles.badgeWrap}>
              <Badge tone={enabled ? 'success' : 'neutral'} label={t(enabled ? 'security.settings.on' : 'security.settings.off')} testID="security-status" />
            </View>
          </View>

          {support && !support.available ? (
            <Notice tone={support.reason === 'web' ? 'info' : 'warning'} message={t(`security.unavailable.${support.reason ?? 'error'}`, { method: name })} testID="security-unavailable" />
          ) : null}

          <Card padding="lg">
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text weight="semibold">{t('security.settings.toggle', { method: name })}</Text>
                <Text variant="caption">{t('security.settings.toggleHint')}</Text>
              </View>
              <Switch
                accessibilityLabel={t('security.settings.toggle', { method: name })}
                value={enabled}
                disabled={busy || !available}
                onValueChange={(next) => void change(next)}
                testID="security-toggle"
              />
            </View>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => {
  const c = tokens.color;
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: tokens.space.md, alignItems: 'center' },
    column: { width: '100%', gap: tokens.space.md },
    hero: { alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.lg },
    halo: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted, borderWidth: 1, borderColor: c.border, marginBottom: tokens.space.xs },
    haloOn: { backgroundColor: c.primarySoft },
    circle: {
      width: 92,
      height: 92,
      borderRadius: 46,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      boxShadow: tokens.shadow.card,
    },
    circleOn: { borderColor: c.primary },
    tick: {
      position: 'absolute',
      right: 12,
      bottom: 12,
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.success,
      borderWidth: 3,
      borderColor: c.background,
    },
    center: { textAlign: 'center' },
    badgeWrap: { alignItems: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    flex: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
  });
});
