/**
 * The product's letter mark (Phase 15, D12): the first letter of the configured app name on a
 * primary tile. No logo is invented; the owner's logo replaces this when it is supplied.
 *
 * `onBrand` draws it for the violet brand backdrop (BrandGradient): a white tile with a violet
 * letter, and white text beside it.
 */
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useBranding } from './context';

const SIZES = {
  md: { box: 44, variant: 'heading', letter: undefined },
  lg: { box: 56, variant: 'title', letter: undefined },
  xl: { box: 88, variant: 'display', letter: { fontSize: 44, lineHeight: 52 } },
} as const;

export function BrandMark({
  size = 'md',
  showName = false,
  tagline,
  onBrand = false,
  testID = 'brand-mark',
}: {
  size?: keyof typeof SIZES;
  showName?: boolean;
  tagline?: string;
  onBrand?: boolean;
  testID?: string;
}) {
  const { appName } = useBranding();
  const initial = Array.from(appName.trim())[0]?.toUpperCase() ?? '';
  const spec = SIZES[size];
  const radius = size === 'xl' ? 28 : tokens.radius.card;

  return (
    <View style={styles.row} testID={testID}>
      <View
        style={[styles.tile, onBrand && styles.tileOnBrand, { width: spec.box, height: spec.box, borderRadius: radius }]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant={spec.variant} tone="inverse" weight="bold" style={[spec.letter, onBrand && styles.letterOnBrand]}>
          {initial}
        </Text>
      </View>
      {showName ? (
        <View style={styles.text}>
          <Text variant="heading" weight="bold" style={onBrand && styles.nameOnBrand}>
            {appName}
          </Text>
          {tagline ? (
            <Text variant="small" style={onBrand && styles.taglineOnBrand}>
              {tagline}
            </Text>
          ) : null}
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
    tileOnBrand: {
      backgroundColor: tokens.palette.surface,
      boxShadow: `0px 12px 32px ${tokens.palette.sidebar}66`,
    },
    letterOnBrand: { color: tokens.palette.primary },
    text: { flexShrink: 1, minWidth: 0, gap: tokens.space.xxs },
    nameOnBrand: { color: tokens.palette.surface },
    taglineOnBrand: { color: tokens.palette.lavender },
  }),
);
