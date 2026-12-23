import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Switch } from './Switch';

const c = tokens.color;

/**
 * A label (and optional description) with a switch on the right. The whole row toggles on tap.
 * `boxed` draws it as a bordered tile that takes the tone's soft colour when on (e.g. a confirmation).
 */
export function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
  error,
  tone = 'primary',
  boxed = false,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  error?: string;
  tone?: 'primary' | 'danger' | 'success';
  boxed?: boolean;
  testID?: string;
}) {
  const soft = tone === 'danger' ? { bg: c.dangerSoft, border: c.danger } : tone === 'success' ? { bg: c.successSoft, border: c.success } : { bg: c.primarySoft, border: c.primary };
  return (
    <View style={styles.field}>
      <Pressable
        // The switch itself is the accessible control; the row is a bigger tap area for sighted users.
        accessible={false}
        disabled={disabled}
        onPress={() => onChange(!value)}
        style={[styles.toggle, boxed && styles.boxed, boxed && value && { backgroundColor: soft.bg, borderColor: soft.border }, error && boxed ? { borderColor: c.danger } : null]}
      >
        <View style={styles.flex}>
          <Text variant="label" weight={boxed ? 'semibold' : undefined}>
            {label}
          </Text>
          {description ? <Text variant="small">{description}</Text> : null}
        </View>
        <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} tone={tone} testID={testID} />
      </Pressable>
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0, gap: 2 },
    field: { gap: tokens.space.xs + 2 },
    toggle: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget },
    boxed: {
      paddingVertical: tokens.space.sm + 4,
      paddingHorizontal: tokens.space.md,
      borderRadius: tokens.radius.card - 4,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surfaceMuted,
    },
  }),
);
