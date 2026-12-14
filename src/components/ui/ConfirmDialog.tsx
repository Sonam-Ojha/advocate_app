/** Confirmation dialog (Phase 15) for actions that cannot be undone or that change a lot. */
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { Button } from './Button';
import { useReducedMotion } from '@/lib/reducedMotion';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button for destructive actions. */
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
}

export function ConfirmDialog({ visible, title, message, confirmLabel, cancelLabel, destructive = false, loading = false, onConfirm, onCancel, testID = 'confirm-dialog' }: ConfirmDialogProps) {
  const reducedMotion = useReducedMotion();
  const { t } = useTranslation();
  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={cancelLabel ?? t('ux.confirm.cancel')} onPress={onCancel}>
          <View style={styles.backdrop} />
        </Pressable>
        <View style={styles.panel} accessibilityViewIsModal accessibilityRole="alert" testID={testID}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text variant="small">{message}</Text> : null}
          <View style={styles.actions}>
            <Button title={cancelLabel ?? t('ux.confirm.cancel')} variant="secondary" onPress={onCancel} disabled={loading} testID={`${testID}-cancel`} />
            <Button
              title={confirmLabel ?? t('ux.confirm.confirm')}
              variant={destructive ? 'danger' : 'primary'}
              onPress={onConfirm}
              loading={loading}
              testID={`${testID}-confirm`}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: tokens.space.lg },
    backdrop: { flex: 1, backgroundColor: tokens.color.overlay },
    panel: {
      width: '100%',
      maxWidth: 420,
      gap: tokens.space.sm + 4,
      padding: tokens.space.lg,
      borderRadius: tokens.radius.card + 4,
      backgroundColor: tokens.color.surface,
      boxShadow: tokens.shadow.raised,
    },
    actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: tokens.space.sm, marginTop: tokens.space.sm },
  }),
);
