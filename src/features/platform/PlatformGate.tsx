/**
 * Phase 18 (D4, D5): covers the whole app while maintenance mode is on or this version is below the minimum, and shows a slim
 * "new version" bar when a newer version exists. Opens only the https store link set in the console (never a payment page).
 */
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpCircle, Download, RefreshCw, Wrench, X } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { useInsets } from '@/lib/safeArea';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { safeStoreUrl, usePlatformGate } from './gate';

export function PlatformGate() {
  const { t, i18n } = useTranslation();
  const insets = useInsets();
  const queryClient = useQueryClient();
  const { maintenance, update } = usePlatformGate();
  const [checking, setChecking] = useState(false);

  if (!maintenance && !update) return null;

  const check = () => {
    setChecking(true);
    void queryClient.invalidateQueries({ queryKey: ['system', 'config'] }).finally(() => {
      setChecking(false);
      void queryClient.invalidateQueries();
    });
  };

  const storeUrl = safeStoreUrl(update?.storeUrl);
  const isUpdate = update !== null;
  const Icon = isUpdate ? ArrowUpCircle : Wrench;

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.cover, { paddingTop: insets.top + tokens.space.xl, paddingBottom: insets.bottom + tokens.space.lg }]}
      accessibilityViewIsModal
      testID={isUpdate ? 'update-required' : 'maintenance-screen'}
    >
      <View style={styles.center}>
        <View style={styles.badge}>
          <Icon size={tokens.iconSize.xl} color={isUpdate ? tokens.color.primary : tokens.color.warningStrong} />
        </View>
        <Text variant="title" style={styles.text} accessibilityRole="header">
          {isUpdate ? t('platformGate.updateTitle') : t('platformGate.maintenanceTitle')}
        </Text>
        <Text style={styles.text} testID="platform-gate-message">
          {isUpdate ? (update.message ?? t('platformGate.updateDefault')) : (maintenance?.message ?? t('platformGate.maintenanceDefault'))}
        </Text>
        {!isUpdate && maintenance?.endsAt ? (
          <Text variant="muted" style={styles.text}>
            {t('platformGate.maintenanceEnds', { date: formatDateTime(maintenance.endsAt, i18n.language) })}
          </Text>
        ) : null}
        {!isUpdate ? <Notice tone="info" message={t('platformGate.maintenanceSafe')} /> : null}
        {isUpdate && !storeUrl ? <Notice tone="info" message={t('platformGate.updateNoStore')} /> : null}
      </View>
      <View style={styles.actions}>
        {isUpdate ? (
          storeUrl ? (
            <Button title={t('platformGate.updateNow')} icon={Download} block onPress={() => void Linking.openURL(storeUrl)} testID="platform-gate-store" />
          ) : null
        ) : (
          <Button title={t('platformGate.checkAgain')} variant="secondary" icon={RefreshCw} block loading={checking} onPress={check} testID="platform-gate-check" />
        )}
      </View>
    </View>
  );
}

let dismissedThisSession = false;

/** "A new version is available": shown above screens until dismissed (for this run of the app). */
export function UpdateBanner() {
  const { t } = useTranslation();
  const { optionalUpdate } = usePlatformGate();
  const [dismissed, setDismissed] = useState(dismissedThisSession);
  if (!optionalUpdate || dismissed) return null;
  const storeUrl = safeStoreUrl(optionalUpdate.storeUrl);
  const dismiss = () => {
    dismissedThisSession = true;
    setDismissed(true);
  };
  return (
    <View style={styles.banner} testID="update-banner">
      <ArrowUpCircle size={tokens.iconSize.sm} color={tokens.color.primary} />
      <View style={styles.flex}>
        <Text variant="small" weight="semibold">
          {t('platformGate.optionalTitle')}
        </Text>
        <Text variant="small">{t('platformGate.optionalBody')}</Text>
      </View>
      {storeUrl ? <Button title={t('platformGate.updateNow')} size="sm" variant="secondary" onPress={() => void Linking.openURL(storeUrl)} testID="update-banner-store" /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('platformGate.later')} hitSlop={tokens.space.sm} onPress={dismiss} testID="update-banner-dismiss">
        <X size={tokens.iconSize.sm} color={tokens.color.muted} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    cover: { backgroundColor: tokens.color.background, zIndex: 900, elevation: 900, paddingHorizontal: tokens.space.lg, justifyContent: 'space-between' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.space.md, maxWidth: 420, width: '100%', alignSelf: 'center' },
    badge: { width: tokens.space.xxl + tokens.space.md, height: tokens.space.xxl + tokens.space.md, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: tokens.color.primarySoft },
    text: { textAlign: 'center' },
    actions: { gap: tokens.space.sm, maxWidth: 420, width: '100%', alignSelf: 'center' },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      paddingHorizontal: tokens.space.md,
      paddingVertical: tokens.space.sm,
      backgroundColor: tokens.color.primarySoft,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: tokens.color.border,
    },
    flex: { flex: 1, minWidth: 0 },
  }),
);
