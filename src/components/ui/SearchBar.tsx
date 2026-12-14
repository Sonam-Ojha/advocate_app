/** Search field (Phase 15): magnifier, clear button, search keyboard key; 44-pt touch targets. */
import { Search, X } from 'lucide-react-native';
import { useState, type ComponentRef, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { scaled, useFontScale } from '@/lib/fontScale';
import { fontFamilyFor } from '@/theme/fonts';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

export interface SearchBarProps extends Omit<TextInputProps, 'value' | 'onChangeText'> {
  value: string;
  onChangeText: (value: string) => void;
  /** Accessible name of the field (defaults to the placeholder). */
  label?: string;
  testID?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function SearchBar({ value, onChangeText, label, placeholder, testID = 'search-bar', style, ref, onFocus, onBlur, ...props }: SearchBarProps) {
  const { t, i18n } = useTranslation();
  const scale = useFontScale();
  // Focus is shown on the whole field (primary border, like TextField), not by the browser's box around the inner input.
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, focused && styles.focused, style as object]} accessibilityRole="search">
      <Search size={tokens.iconSize.md} color={tokens.color.muted} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? t('ux.search.placeholder')}
        placeholderTextColor={tokens.color.muted}
        accessibilityLabel={label ?? placeholder ?? t('ux.search.placeholder')}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        style={[styles.input, { fontFamily: fontFamilyFor('regular', i18n.language), fontSize: scaled(tokens.fontSize.md, scale) }]}
        testID={testID}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        {...props}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('ux.search.clear')} onPress={() => onChangeText('')} hitSlop={6} style={styles.clear} testID={`${testID}-clear`}>
          <X size={tokens.iconSize.sm + 2} color={tokens.color.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      minHeight: tokens.layout.controlHeight,
      paddingLeft: tokens.space.sm + 4,
      borderRadius: tokens.radius.pill,
      borderWidth: 1,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surfaceMuted,
    },
    focused: { borderColor: tokens.color.primary, borderWidth: 2, paddingLeft: tokens.space.sm + 3 },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: tokens.layout.controlHeight,
      color: tokens.color.foreground,
      paddingVertical: 0,
      ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
    },
    clear: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  }),
);
