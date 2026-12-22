import { StyleSheet, Switch, View } from 'react-native';

import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

const c = tokens.color;

/** A label (and optional description) with a switch on the right. */
export function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
  error,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  error?: string;
  testID?: string;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.toggle}>
        <View style={styles.flex}>
          <Text variant="label">{label}</Text>
          {description ? <Text variant="small">{description}</Text> : null}
        </View>
        <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} trackColor={{ true: c.primary, false: c.border }} testID={testID} />
      </View>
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
    flex: { flex: 1, minWidth: 0 },
    field: { gap: tokens.space.xs + 2 },
    toggle: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget },
  }),
);
