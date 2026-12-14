/**
 * Toasts (Phase 15): short confirmations and errors shown above the bottom navigation. Each toast
 * is announced to screen readers, disappears after a few seconds (longer with an action) and can
 * be dismissed. `useToast()` works anywhere below `ToastProvider` (in AppProviders).
 */
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useInsets } from '@/lib/safeArea';
import { useTranslation } from 'react-i18next';

import { useReducedMotion } from '@/lib/reducedMotion';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { softTone } from './tones';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  /** e.g. "Undo" or "Retry". */
  action?: { label: string; onPress: () => void };
  /** Milliseconds; default 4 s (6 s with an action). */
  duration?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'message' | 'tone'>> {
  id: number;
  action?: ToastInput['action'];
  duration: number;
}

interface ToastContextValue {
  show: (toast: ToastInput) => void;
  dismiss: (id?: number) => void;
}

const ICONS: Record<ToastTone, LucideIcon> = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert };
const SOFT: Record<ToastTone, keyof typeof softTone> = { info: 'primary', success: 'success', warning: 'warning', danger: 'danger' };

const fallback: ToastContextValue = {
  // Outside the provider (isolated component tests) the message is still announced.
  show: (toast) => AccessibilityInfo.announceForAccessibility?.(toast.message),
  dismiss: () => undefined,
};

const ToastContext = createContext<ToastContextValue>(fallback);

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

/** Space kept free under the toasts (the bottom tab bar is about 64 pt). */
const BOTTOM_CLEARANCE = tokens.space.xxl + tokens.space.lg;
const MAX_VISIBLE = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id?: number) => {
    setToasts((current) => (id === undefined ? [] : current.filter((toast) => toast.id !== id)));
  }, []);

  const show = useCallback((input: ToastInput) => {
    const id = next.current++;
    const item: ToastItem = {
      id,
      message: input.message,
      tone: input.tone ?? 'info',
      action: input.action,
      duration: input.duration ?? (input.action ? 6000 : 4000),
    };
    setToasts((current) => [...current, item].slice(-MAX_VISIBLE));
    AccessibilityInfo.announceForAccessibility?.(input.message);
  }, []);

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastHost toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastHost({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  const insets = useInsets();
  if (toasts.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + BOTTOM_CLEARANCE, left: insets.left + tokens.space.md, right: insets.right + tokens.space.md }]} testID="toast-host">
      {toasts.map((toast) => (
        <ToastView key={toast.id} toast={toast} onDismiss={() => onDismiss(toast.id)} />
      ))}
    </View>
  );
}

function ToastView({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const Icon = ICONS[toast.tone];
  const soft = softTone[SOFT[toast.tone]];

  useEffect(() => {
    if (!reduced) Animated.timing(opacity, { toValue: 1, duration: tokens.motion.normal, useNativeDriver: true }).start();
    else opacity.setValue(1);
  }, [opacity, reduced]);

  useEffect(() => {
    const timer = setTimeout(onDismiss, toast.duration);
    return () => clearTimeout(timer);
  }, [onDismiss, toast.duration]);

  return (
    <Animated.View
      style={[styles.toast, { opacity }]}
      accessibilityLiveRegion={toast.tone === 'danger' ? 'assertive' : 'polite'}
      accessibilityRole={toast.tone === 'danger' ? 'alert' : 'text'}
      testID={`toast-${toast.tone}`}
    >
      <View style={[styles.icon, { backgroundColor: soft.background }]}>
        <Icon size={tokens.iconSize.sm + 2} color={soft.foreground} />
      </View>
      <Text variant="label" style={styles.message} testID="toast-message">
        {toast.message}
      </Text>
      {toast.action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toast.action.label}
          onPress={() => {
            toast.action?.onPress();
            onDismiss();
          }}
          hitSlop={6}
          style={styles.action}
          testID="toast-action"
        >
          <Text variant="label" weight="semibold" tone="primary">
            {toast.action.label}
          </Text>
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t('ux.toast.dismiss')} onPress={onDismiss} hitSlop={8} style={styles.close} testID="toast-dismiss">
        <X size={tokens.iconSize.sm} color={tokens.color.muted} />
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    host: { position: 'absolute', gap: tokens.space.sm, alignItems: 'center' },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm + 4,
      width: '100%',
      maxWidth: 520,
      minHeight: tokens.layout.touchTarget + tokens.space.sm,
      paddingVertical: tokens.space.sm,
      paddingLeft: tokens.space.sm + 4,
      paddingRight: tokens.space.xs,
      borderRadius: tokens.radius.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.color.borderStrong,
      backgroundColor: tokens.color.surface,
      boxShadow: tokens.shadow.raised,
    },
    icon: { width: tokens.iconSize.xl, height: tokens.iconSize.xl, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center' },
    message: { flex: 1, minWidth: 0 },
    action: { minHeight: tokens.layout.touchTarget, justifyContent: 'center', paddingHorizontal: tokens.space.sm },
    close: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  }),
);
