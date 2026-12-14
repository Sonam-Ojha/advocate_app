import { UserRound } from 'lucide-react-native';
import { View } from 'react-native';

import { initialsOf } from '@/lib/initials';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';

export function Avatar({ name, size = 40 }: { name?: string | null; size?: number }) {
  const initials = name ? initialsOf(name) : '';
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tokens.color.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {initials ? (
        <Text variant="label" weight="semibold" tone="primary">
          {initials}
        </Text>
      ) : (
        <UserRound size={size / 2} color={tokens.color.primary} />
      )}
    </View>
  );
}
