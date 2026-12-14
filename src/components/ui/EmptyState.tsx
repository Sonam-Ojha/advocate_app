import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { IconTile } from './IconTile';
import type { Tone } from './tones';
import { themedStyles } from '@/theme/themedStyles';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  tone?: Tone;
  action?: ReactNode;
}

/** Honest "nothing here (yet)" message. */
export function EmptyState({ icon, title, description, tone = 'primary', action }: EmptyStateProps) {
  return (
    <View style={styles.box}>
      <IconTile icon={icon} tone={tone} size="lg" />
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      {description ? (
        <Text variant="small" style={styles.center}>
          {description}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  box: { alignItems: 'center', gap: tokens.space.sm + 4, paddingVertical: tokens.space.xl, paddingHorizontal: tokens.space.md },
  center: { textAlign: 'center' },
}));
