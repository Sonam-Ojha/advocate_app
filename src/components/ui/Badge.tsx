import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { softTone, type Tone } from './tones';
import { themedStyles } from '@/theme/themedStyles';

interface BadgeProps {
  label: string;
  tone?: Tone;
  icon?: LucideIcon;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Small status pill. The label carries the `testID` so tests can read it. */
export function Badge({ label, tone = 'neutral', icon: Icon, testID, style }: BadgeProps) {
  const t = softTone[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.background }, style]}>
      {Icon ? <Icon size={14} color={t.foreground} /> : null}
      <Text variant="caption" style={{ color: t.foreground }} testID={testID}>
        {label}
      </Text>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: tokens.space.xs,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: tokens.space.xxs,
    borderRadius: tokens.radius.sm,
  },
}));
