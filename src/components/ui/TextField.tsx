import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { scaled, useFontScale } from '@/lib/fontScale';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { themedStyles } from '@/theme/themedStyles';

export interface TextFieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string;
  /** The label is only read out (a card title above already names the field). */
  hideLabel?: boolean;
}

/** Labelled text input with hint and error text; 8px radius, 44pt minimum height. */
export function TextField({ label, hint, error, hideLabel = false, style, onFocus, onBlur, ...props }: TextFieldProps) {
  const { i18n } = useTranslation();
  const scale = useFontScale();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? tokens.color.danger : focused ? tokens.color.primary : tokens.color.border;

  return (
    <View style={styles.field}>
      {hideLabel ? null : <Text variant="label">{label}</Text>}
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        aria-invalid={error ? true : undefined}
        placeholderTextColor={tokens.color.muted}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          { borderColor, fontFamily: fontFamilyFor('regular', i18n.language), fontSize: scaled(tokens.fontSize.md, scale) },
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small">{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  field: { gap: tokens.space.xs + 2 },
  input: {
    minHeight: tokens.layout.controlHeight,
    borderWidth: 1,
    borderRadius: tokens.radius.control,
    paddingHorizontal: tokens.space.sm + 4,
    backgroundColor: tokens.color.surface,
    color: tokens.color.foreground,
    fontSize: tokens.fontSize.md,
  },
}));
