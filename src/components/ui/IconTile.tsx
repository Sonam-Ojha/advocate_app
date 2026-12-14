import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { tokens } from '@/theme/tokens';

import { softTone, type Tone } from './tones';

const SIZES = { sm: { box: 32, icon: 16 }, md: { box: 40, icon: 20 }, lg: { box: 48, icon: 24 } };

/** Tinted rounded square holding an icon. */
export function IconTile({ icon: Icon, tone = 'primary', size = 'md' }: { icon: LucideIcon; tone?: Tone; size?: keyof typeof SIZES }) {
  const s = SIZES[size];
  const t = softTone[tone];
  return (
    <View
      style={{
        width: s.box,
        height: s.box,
        borderRadius: tokens.radius.control,
        backgroundColor: t.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={s.icon} color={t.foreground} />
    </View>
  );
}
