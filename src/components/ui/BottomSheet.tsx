/**
 * Bottom sheet (Phase 15): a modal panel that slides up from the bottom edge, with a grab
 * handle, a title, a close button, the safe-area inset below and room for the keyboard. On
 * tablets it is a centred panel of limited width. Tapping the backdrop or the back button closes it.
 */
import { X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useReducedMotion } from '@/lib/reducedMotion';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Buttons pinned under the content (e.g. Save / Cancel). */
  footer?: ReactNode;
  /** Scroll the content (default) or let it manage its own scrolling (lists). */
  scroll?: boolean;
  testID?: string;
}

export function BottomSheet({ visible, onClose, title, description, children, footer, scroll = true, testID = 'bottom-sheet' }: BottomSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(0));
  const wide = width >= tokens.breakpoint.md;

  useEffect(() => {
    if (!visible) return;
    if (reduced) {
      offset.setValue(0);
      return;
    }
    offset.setValue(tokens.space.xxl * 2);
    Animated.timing(offset, { toValue: 0, duration: tokens.motion.slow, useNativeDriver: true }).start();
  }, [visible, reduced, offset]);

  const Body = scroll ? ScrollView : View;

  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('ux.sheet.close')} onPress={onClose} testID={`${testID}-backdrop`}>
          <View style={styles.backdrop} />
        </Pressable>
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            wide ? styles.panelWide : null,
            { maxHeight: Math.round(height * 0.88), paddingBottom: insets.bottom + tokens.space.md, transform: [{ translateY: offset }] },
          ]}
          testID={testID}
        >
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text variant="heading" accessibilityRole="header">
                {title}
              </Text>
              {description ? <Text variant="small">{description}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('ux.sheet.close')} onPress={onClose} hitSlop={8} style={styles.close} testID={`${testID}-close`}>
              <X size={tokens.iconSize.md} color={tokens.color.foreground} />
            </Pressable>
          </View>
          <Body style={styles.body} {...(scroll ? { contentContainerStyle: styles.content, keyboardShouldPersistTaps: 'handled' as const } : {})}>
            {scroll ? children : <View style={[styles.content, styles.fill]}>{children}</View>}
          </Body>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: tokens.color.overlay },
    panel: {
      width: '100%',
      backgroundColor: tokens.color.surface,
      borderTopLeftRadius: tokens.radius.card + 4,
      borderTopRightRadius: tokens.radius.card + 4,
      boxShadow: tokens.shadow.raised,
      paddingTop: tokens.space.sm,
    },
    panelWide: { alignSelf: 'center', maxWidth: 560, borderRadius: tokens.radius.card + 4, marginBottom: tokens.space.lg },
    handle: { alignSelf: 'center', width: tokens.space.xl + tokens.space.sm, height: tokens.space.xs, borderRadius: tokens.radius.pill, backgroundColor: tokens.color.borderStrong },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm, paddingHorizontal: tokens.space.md, paddingTop: tokens.space.sm },
    headText: { flex: 1, minWidth: 0, gap: tokens.space.xxs, paddingTop: tokens.space.sm },
    close: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
    body: { flexGrow: 0 },
    content: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm, gap: tokens.space.sm + 4 },
    fill: { flexShrink: 1 },
    footer: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm, paddingHorizontal: tokens.space.md, paddingTop: tokens.space.sm, justifyContent: 'flex-end' },
  }),
);
