/**
 * More → Delete my account (advocates and clients): closes the account at once (deactivated, signed out everywhere). Said
 * plainly before anything is sent: the data is not erased.
 *
 * Layout: a header (danger icon, title, one line), a "What happens" card with three points, then the form card
 * (optional reason, a boxed confirmation switch and the full-width danger button).
 */
import { Stack } from 'expo-router';
import { DatabaseBackup, LogOut, UserX, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button, Card, IconTile, Notice, TextField, useToast, type Tone } from '@/components/ui';
import { softTone } from '@/components/ui/tones';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useAuth } from '@/features/auth/context';
import { practiceStyles as s } from '@/features/practice/components';
import { apiErrorText } from '@/lib/api/errorText';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { DELETION_ERRORS, useDeleteAccount } from './deletion';

const POINTS: { key: 'closed' | 'signedOut' | 'dataKept'; icon: LucideIcon; tone: Tone }[] = [
  { key: 'closed', icon: UserX, tone: 'danger' },
  { key: 'signedOut', icon: LogOut, tone: 'warning' },
  { key: 'dataKept', icon: DatabaseBackup, tone: 'success' },
];

export function DeletionRequestScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { signOut } = useAuth();
  const remove = useDeleteAccount();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const failure = apiErrorText(remove.error, t, 'accountDeletion', DELETION_ERRORS);
  const danger = softTone.danger;
  return (
    <Screen testID="deletion-screen">
      <Stack.Screen options={{ title: t('accountDeletion.title') }} />

      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: danger.background }]}>
          <UserX size={28} color={danger.foreground} />
        </View>
        <Text variant="title" accessibilityRole="header" style={styles.center}>
          {t('accountDeletion.formTitle')}
        </Text>
        <Text variant="small" style={styles.center}>
          {t('accountDeletion.formDescription')}
        </Text>
      </View>

      <Card padding="lg" testID="deletion-explainer">
        <View accessible style={styles.points}>
          <Text variant="caption" style={styles.eyebrow}>
            {t('accountDeletion.whatHappensTitle')}
          </Text>
          {POINTS.map((point) => (
            <View key={point.key} style={styles.point}>
              <IconTile icon={point.icon} tone={point.tone} size="sm" />
              <Text style={styles.pointText}>{t(`accountDeletion.points.${point.key}`)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card padding="lg" testID="deletion-form">
        <View style={styles.form}>
          <Text variant="heading" accessibilityRole="header">
            {t('accountDeletion.confirmTitle')}
          </Text>
          <TextField label={t('accountDeletion.reason')} value={reason} onChangeText={setReason} multiline maxLength={1000} hint={t('accountDeletion.reasonHint')} style={s.multiline} testID="deletion-reason" />
          <ToggleRow boxed tone="danger" label={t('accountDeletion.confirm')} description={t('accountDeletion.confirmHint')} value={confirmed} onChange={setConfirmed} testID="deletion-confirm" />
          {failure ? (
            <View accessibilityLiveRegion="assertive">
              <Notice tone="danger" message={failure} testID="deletion-error" />
            </View>
          ) : null}
          <Button
            title={t('accountDeletion.submit')}
            icon={UserX}
            variant="danger"
            block
            disabled={!confirmed}
            loading={remove.isPending}
            // The account is closed and every session ended: leave the signed-in area.
            onPress={() =>
              remove.mutate(reason, {
                onSuccess: () => {
                  toast.show({ message: t('accountDeletion.done'), tone: 'success' });
                  void signOut();
                },
              })
            }
            testID="submit-deletion"
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    header: { alignItems: 'center', gap: tokens.space.xs + 2, paddingVertical: tokens.space.sm },
    headerIcon: { width: 64, height: 64, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: tokens.space.xs },
    center: { textAlign: 'center' },
    points: { gap: tokens.space.md },
    eyebrow: { textTransform: 'uppercase', letterSpacing: 0.6 },
    point: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    pointText: { flex: 1, minWidth: 0 },
    form: { gap: tokens.space.md },
  }),
);
