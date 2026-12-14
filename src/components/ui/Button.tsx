import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { themedStyles } from '@/theme/themedStyles';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  block?: boolean;
  style?: StyleProp<ViewStyle>;
}

const c = tokens.color;

const VARIANTS = themedStyles<Record<ButtonVariant, { bg: string; pressed: string; fg: string; border?: string }>>(() => ({
  primary: { bg: c.primary, pressed: c.primaryHover, fg: c.primaryForeground },
  secondary: { bg: c.surface, pressed: c.surfaceMuted, fg: c.foreground, border: c.border },
  ghost: { bg: 'transparent', pressed: c.primarySoft, fg: c.primary },
  danger: { bg: c.danger, pressed: c.dangerStrong, fg: c.primaryForeground },
}));

/** Button with 8px radius, 44pt minimum touch target and pressed state. */
export function Button({
  title,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  block = false,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const v = VARIANTS[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: loading }}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        block && styles.block,
        {
          backgroundColor: pressed ? v.pressed : v.bg,
          borderColor: v.border ?? 'transparent',
          borderWidth: v.border ? 1 : 0,
          opacity: inactive ? 0.55 : 1,
        },
        variant !== 'ghost' && { boxShadow: tokens.shadow.card },
        style,
      ]}
      {...props}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator size="small" color={v.fg} /> : Icon ? <Icon size={18} color={v.fg} /> : null}
        <Text variant="label" weight="semibold" style={[styles.label, { color: v.fg }]}>
          {title}
        </Text>
        {IconRight ? <IconRight size={18} color={v.fg} /> : null}
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  base: {
    borderRadius: tokens.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    // A long label (Hindi, Extra Large text) wraps inside the button instead of running out of it.
    maxWidth: '100%',
    paddingVertical: tokens.space.xs,
  },
  md: { minHeight: tokens.layout.touchTarget + 4, paddingHorizontal: tokens.space.md + 4 },
  sm: { minHeight: tokens.layout.touchTarget, paddingHorizontal: tokens.space.md },
  block: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, flexShrink: 1, maxWidth: '100%' },
  label: { textAlign: 'center' },
}));
