/**
 * The product's letter mark (Phase 15, D12): the first letter of the configured app name on a
 * primary tile. No logo is invented; the owner's logo replaces this when it is supplied.
 */
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useBranding } from './context';

const SIZES = { md: { box: 44, variant: 'heading' }, lg: { box: 56, variant: 'title' } } as const;

export function BrandMark({ size = 'md', showName = false, tagline }: { size?: keyof typeof SIZES; showName?: boolean; tagline?: string }) {
  const { appName } = useBranding();
  const initial = Array.from(appName.trim())[0]?.toUpperCase() ?? '';
  const spec = SIZES[size];

  return (
    <View style={styles.row} testID="brand-mark">
      <View style={[styles.tile, { width: spec.box, height: spec.box }]} accessible={false} importantForAccessibility="no-hide-descendants">
        <Text variant={spec.variant} tone="inverse">
          {initial}
        </Text>
      </View>
      {showName ? (
        <View style={styles.text}>
          <Text variant="heading" weight="bold">
            {appName}
          </Text>
          {tagline ? <Text variant="small">{tagline}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
    tile: {
      borderRadius: tokens.radius.card,
      backgroundColor: tokens.color.primary,
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: tokens.shadow.raised,
    },
    text: { flexShrink: 1, minWidth: 0, gap: tokens.space.xxs },
  }),
);
