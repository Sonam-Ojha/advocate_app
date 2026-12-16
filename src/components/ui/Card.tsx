import { StyleSheet, View, type ViewProps } from 'react-native';

import { getActiveScheme } from '@/theme/scheme';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

export interface CardProps extends ViewProps {
  /** Inner padding; `none` for edge-to-edge content such as lists. */
  padding?: 'none' | 'md' | 'lg';
}

/** Surface container: 16px radius and a soft shadow; the hairline border is kept only in the dark theme, where a shadow does not show. */
export function Card({ padding = 'md', style, ...props }: CardProps) {
  return <View style={[styles.card, padding !== 'none' && styles[padding], style]} {...props} />;
}

const styles = themedStyles(() => StyleSheet.create({
  card: {
    backgroundColor: tokens.color.surface,
    borderRadius: tokens.radius.card,
    borderWidth: getActiveScheme() === 'dark' ? StyleSheet.hairlineWidth : 0,
    borderColor: tokens.color.border,
    boxShadow: tokens.shadow.card,
    gap: tokens.space.md - 4,
  },
  md: { padding: tokens.space.md },
  lg: { padding: tokens.space.lg },
}));
