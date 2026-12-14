import { View } from 'react-native';

import { tokens } from '@/theme/tokens';

import { Text } from '../Text';

/** Screen title block: large title with an optional muted subtitle. */
export function ScreenHeader({ title, description }: { title: string; description?: string }) {
  return (
    <View style={{ gap: tokens.space.xs }}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text variant="small">{description}</Text> : null}
    </View>
  );
}
