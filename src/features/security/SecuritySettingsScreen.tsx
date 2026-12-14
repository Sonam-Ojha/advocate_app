/**
 * App lock settings (Phase 15, D7): turn biometric unlock on or off for this device. Both need a
 * successful check first. Explains when the device has no sensor, nothing enrolled, or when the app
 * runs in a browser. Pending native-device verification.
 */
import { Stack } from 'expo-router';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Notice, useToast } from '@/components/ui';
import { useBranding } from '@/features/branding/context';
import { Section } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { authenticate, biometricSupport, isLockEnabled, setLockEnabled, type BiometricSupport } from './biometric';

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
    const result = await authenticate(t(next ? 'security.settings.confirmOn' : 'security.settings.confirmOff', { app: appName }), t('security.lock.cancel'));
    if (result.success) {
      await setLockEnabled(next);
      setEnabled(next);
      toast.show({ message: t(next ? 'security.settings.turnedOn' : 'security.settings.turnedOff'), tone: 'success' });
    } else {
      toast.show({ message: t('security.settings.notChanged'), tone: 'warning' });
    }
    setBusy(false);
  };

  const Icon = support?.kinds.includes('face') ? ScanFace : Fingerprint;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']} testID="security-screen">
      <Stack.Screen options={{ title: t('security.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          <Section title={t('security.settings.title')} description={t('security.settings.description', { app: appName })} testID="security-lock">
            {support && !support.available ? (
              <Notice tone={support.reason === 'web' ? 'info' : 'warning'} message={t(`security.unavailable.${support.reason ?? 'error'}`)} testID="security-unavailable" />
            ) : null}
            <View style={styles.row}>
              <Icon size={tokens.iconSize.lg} color={support?.available ? tokens.color.primary : tokens.color.muted} />
              <View style={styles.flex}>
                <Text weight="semibold">{t('security.settings.toggle')}</Text>
                <Text variant="small">{t('security.settings.toggleHint')}</Text>
              </View>
              <Switch
                accessibilityLabel={t('security.settings.toggle')}
                value={enabled}
                disabled={busy || !support?.available}
                onValueChange={(next) => void change(next)}
                trackColor={{ true: tokens.color.primary, false: tokens.color.borderStrong }}
                thumbColor={tokens.color.surface}
                testID="security-toggle"
              />
            </View>
            <Text variant="caption">{t('security.settings.privacy')}</Text>
          </Section>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: tokens.color.background },
    content: { padding: tokens.space.md, alignItems: 'center' },
    column: { width: '100%', gap: tokens.space.md },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    flex: { flex: 1, minWidth: 0 },
  }),
);
