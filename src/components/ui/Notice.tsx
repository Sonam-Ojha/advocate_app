import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { softTone } from './tones';
import { themedStyles } from '@/theme/themedStyles';

type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<NoticeTone, { tone: keyof typeof softTone; icon: LucideIcon }> = {
  info: { tone: 'primary', icon: Info },
  success: { tone: 'success', icon: CircleCheck },
  warning: { tone: 'warning', icon: TriangleAlert },
  danger: { tone: 'danger', icon: CircleAlert },
};

interface NoticeProps {
  message: string;
  title?: string;
  tone?: NoticeTone;
  testID?: string;
}

/** Inline message box. Danger notices are announced as alerts. */
export function Notice({ message, title, tone = 'info', testID }: NoticeProps) {
  const { tone: soft, icon: Icon } = TONES[tone];
  const t = softTone[soft];
  return (
    <View
      testID={testID}
      // Read as one message by screen readers.
      accessible
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.box, { backgroundColor: t.background }]}
    >
      <Icon size={18} color={t.foreground} />
      <View style={styles.text}>
        {title ? <Text weight="semibold">{title}</Text> : null}
        <Text variant={title ? 'small' : 'body'}>{message}</Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: tokens.space.sm + 4,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.control,
    alignItems: 'flex-start',
  },
  text: { flex: 1, gap: tokens.space.xxs },
}));
