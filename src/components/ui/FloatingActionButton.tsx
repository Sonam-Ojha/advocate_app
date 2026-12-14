/**
 * A floating round button (Phase 15). Positions come only from `fabLayout()` (features/shell/fab.ts)
 * so buttons never overlap; tones: `primary` (screen actions) and `ai` (the Gmail-style Legal AI
 * button in the accent purple, optionally with a text label when extended).
 */
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import type { FabFrame } from '@/features/shell/fab';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';

export function FloatingActionButton({
  frame,
  icon: Icon,
  label,
  onPress,
  tone = 'primary',
  extended = false,
  testID,
}: {
  frame: FabFrame;
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'ai' | 'surface';
  /** Show the label beside the icon (a wider pill, same height). */
  extended?: boolean;
  testID?: string;
}) {
  const colors =
    tone === 'ai'
      ? { bg: tokens.color.accentStrong, pressed: tokens.color.primary, fg: tokens.color.primaryForeground, border: tokens.color.accentStrong }
      : tone === 'surface'
        ? { bg: tokens.color.surface, pressed: tokens.color.primarySoft, fg: tokens.color.primary, border: tokens.color.border }
        : { bg: tokens.color.primary, pressed: tokens.color.primaryHover, fg: tokens.color.primaryForeground, border: tokens.color.primary };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.fab,
        {
          bottom: frame.bottom,
          right: frame.right,
          minWidth: frame.size,
          height: frame.size,
          borderRadius: tone === 'ai' ? tokens.radius.card : frame.size / 2,
          paddingHorizontal: extended ? tokens.space.md + 2 : 0,
          backgroundColor: pressed ? colors.pressed : colors.bg,
          borderColor: colors.border,
        },
      ]}
    >
      <Icon size={tokens.iconSize.lg} color={colors.fg} />
      {extended ? (
        <Text variant="label" weight="semibold" style={{ color: colors.fg }} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    fab: {
      position: 'absolute',
      flexDirection: 'row',
      gap: tokens.space.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      boxShadow: tokens.shadow.raised,
    },
  }),
);
