/**
 * Select field (Phase 15): shows the chosen option; tapping it opens a bottom sheet with the
 * options as radio rows (with a search box for long lists).
 */
import { Check, ChevronDown } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { BottomSheet } from './BottomSheet';
import { SearchBar } from './SearchBar';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectSheetProps<T extends string> {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  hint?: string;
  /** Show a search box when there are more options than this (default 8). */
  searchAbove?: number;
  testID?: string;
}

export function SelectSheet<T extends string>({ label, value, options, onChange, placeholder, hint, searchAbove = 8, testID = 'select' }: SelectSheetProps<T>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value) ?? null;
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? options.filter((option) => option.label.toLocaleLowerCase().includes(q)) : options;
  }, [options, query]);

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder ?? t('ux.select.placeholder')}`}
        accessibilityHint={t('ux.select.hint')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.control, pressed && styles.pressed]}
        testID={testID}
      >
        <Text style={styles.value} tone={selected ? 'default' : 'muted'} numberOfLines={1}>
          {selected?.label ?? placeholder ?? t('ux.select.placeholder')}
        </Text>
        <ChevronDown size={tokens.iconSize.md} color={tokens.color.muted} />
      </Pressable>
      {hint ? <Text variant="small">{hint}</Text> : null}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label} testID={`${testID}-sheet`}>
        {options.length > searchAbove ? <SearchBar value={query} onChangeText={setQuery} testID={`${testID}-search`} /> : null}
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {filtered.map((option) => {
            const checked = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked, disabled: Boolean(option.disabled) }}
                aria-checked={checked}
                disabled={option.disabled}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery('');
                }}
                style={({ pressed }) => [styles.option, pressed && styles.pressed, option.disabled && styles.disabled]}
                testID={`${testID}-option-${option.value}`}
              >
                <View style={styles.optionText}>
                  <Text weight={checked ? 'semibold' : 'regular'}>{option.label}</Text>
                  {option.description ? <Text variant="small">{option.description}</Text> : null}
                </View>
                {checked ? <Check size={tokens.iconSize.md} color={tokens.color.primary} /> : null}
              </Pressable>
            );
          })}
          {filtered.length === 0 ? <Text variant="small">{t('ux.select.noMatch')}</Text> : null}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    field: { gap: tokens.space.xs + 2 },
    control: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      minHeight: tokens.layout.controlHeight,
      paddingHorizontal: tokens.space.sm + 4,
      borderRadius: tokens.radius.control,
      borderWidth: 1,
      borderColor: tokens.color.borderStrong,
      backgroundColor: tokens.color.surface,
    },
    value: { flex: 1, minWidth: 0 },
    pressed: { backgroundColor: tokens.color.primarySoft },
    option: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget + 4, paddingHorizontal: tokens.space.sm, borderRadius: tokens.radius.control },
    optionText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    disabled: { opacity: 0.5 },
  }),
);
