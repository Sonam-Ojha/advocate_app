/**
 * Single-choice pickers over the practice's records (Phase 13: fee, payment,
 * income / expense and referral forms). One searchable list, one chosen value
 * shown as a chip that can be cleared.
 */
import { Check, Square, SquareCheck, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { TextField } from '@/components/ui';
import { tokens } from '@/theme/tokens';

import { useDebouncedValue } from './hooks';
import { useCases, useClients } from './queries';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

export interface PickedRef {
  uuid: string;
  label: string;
}

export interface SearchOption extends PickedRef {
  /** Second line of the row (a phone number, a case number, a city). */
  detail?: string | null;
}

/**
 * A chosen value (chip with "remove") or a search box with the matching rows.
 * The caller runs the search and passes the rows.
 */
export function SearchSelect({
  label,
  placeholder,
  value,
  onChange,
  search,
  onSearch,
  options,
  loading,
  emptyText,
  hint,
  error,
  disabled,
  testID,
}: {
  label: string;
  placeholder?: string;
  value: PickedRef | null;
  onChange: (value: SearchOption | null) => void;
  search: string;
  onSearch: (text: string) => void;
  options: SearchOption[];
  loading: boolean;
  emptyText: string;
  hint?: string;
  error?: string;
  /** The value is fixed (e.g. the client of an existing fee). */
  disabled?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();

  if (value) {
    return (
      <View style={styles.field} testID={testID}>
        <Text variant="label">{label}</Text>
        <View style={styles.chosen}>
          <Check size={16} color={c.primary} />
          <Text weight="medium" style={styles.flex} testID={testID ? `${testID}-value` : undefined}>
            {value.label}
          </Text>
          {disabled ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('practice.pickers.clear', { label: value.label })}
              hitSlop={tokens.space.sm}
              onPress={() => onChange(null)}
              testID={testID ? `${testID}-clear` : undefined}
            >
              <X size={18} color={c.muted} />
            </Pressable>
          )}
        </View>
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

  return (
    <View style={styles.field} testID={testID}>
      <TextField label={label} placeholder={placeholder} value={search} onChangeText={onSearch} hint={hint} error={error} autoCorrect={false} />
      <View style={styles.results} accessibilityLabel={t('practice.pickers.results', { label })}>
        {options.length === 0 ? (
          <Text variant="small" style={styles.result}>
            {loading ? t('practice.loading') : emptyText}
          </Text>
        ) : (
          options.map((option, index) => (
            <Pressable
              key={option.uuid}
              accessibilityRole="button"
              accessibilityLabel={t('practice.pickers.choose', { label: option.label })}
              onPress={() => onChange(option)}
              style={({ pressed }) => [styles.result, index > 0 && styles.divider, pressed && styles.pressed]}
              testID={testID ? `${testID}-option-${option.uuid}` : undefined}
            >
              <View style={styles.flex}>
                <Text weight="medium">{option.label}</Text>
                {option.detail ? <Text variant="small">{option.detail}</Text> : null}
              </View>
            </Pressable>
          ))
        )}
      </View>
    </View>
  );
}

/** One active client of the selected practice. */
export function ClientSelect({
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  testID = 'client-select',
}: {
  label: string;
  value: PickedRef | null;
  onChange: (value: PickedRef | null) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 250);
  const results = useClients({ q, state: 'active', sort: 'name', per_page: 8 }, !value);
  return (
    <SearchSelect
      label={label}
      placeholder={t('practice.clients.searchPlaceholder')}
      value={value}
      onChange={onChange}
      search={search}
      onSearch={setSearch}
      options={(results.data?.items ?? []).map((client) => ({ uuid: client.uuid, label: client.name, detail: client.phone ?? client.email }))}
      loading={results.isFetching}
      emptyText={t('practice.cases.noClientResults')}
      hint={hint}
      error={error}
      disabled={disabled}
      testID={testID}
    />
  );
}

export interface PickedCase extends PickedRef {
  case_number?: string | null;
  court_name?: string | null;
  category?: string;
}

/** One case (not archived) of the selected practice; the chosen case keeps its number, court and category for prefilling. */
export function CaseSelect({
  label,
  value,
  onChange,
  hint,
  error,
  testID = 'case-select',
}: {
  label: string;
  value: PickedRef | null;
  onChange: (value: PickedCase | null) => void;
  hint?: string;
  error?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 250);
  const results = useCases({ q, state: 'active', sort: 'recent', per_page: 8 }, !value);
  const items = results.data?.items ?? [];
  return (
    <SearchSelect
      label={label}
      placeholder={t('practice.cases.searchPlaceholder')}
      value={value}
      onChange={(option) => {
        const record = option ? items.find((item) => item.uuid === option.uuid) : undefined;
        onChange(option ? { uuid: option.uuid, label: option.label, case_number: record?.case_number, court_name: record?.court_name, category: record?.category } : null);
      }}
      search={search}
      onSearch={setSearch}
      options={items.map((item) => ({ uuid: item.uuid, label: item.title, detail: [item.case_number, item.court_name].filter(Boolean).join(' · ') || null }))}
      loading={results.isFetching}
      emptyText={t('practice.pickers.noCases')}
      hint={hint}
      error={error}
      testID={testID}
    />
  );
}

/** A tick box with its text (a consent, "only clients who owe", a document to attach). */
export function CheckRow({
  label,
  description,
  checked,
  onChange,
  disabled,
  testID,
  children,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  testID?: string;
  children?: ReactNode;
}) {
  const Icon = checked ? SquareCheck : Square;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      aria-checked={checked}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.check, disabled && styles.disabled]}
      testID={testID}
    >
      <Icon size={22} color={checked ? c.primary : c.muted} />
      <View style={styles.flex}>
        <Text>{label}</Text>
        {description ? <Text variant="small">{description}</Text> : null}
        {children}
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  field: { gap: tokens.space.xs + 2 },
  flex: { flex: 1 },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    minHeight: tokens.layout.controlHeight,
    paddingHorizontal: tokens.space.sm + 4,
    paddingVertical: tokens.space.sm,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.primarySoft,
  },
  results: { borderWidth: 1, borderColor: c.border, borderRadius: tokens.radius.control, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.sm + 2, minHeight: tokens.layout.touchTarget },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  pressed: { backgroundColor: c.primarySoft },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm + 2, minHeight: tokens.layout.touchTarget, paddingVertical: tokens.space.xs },
  disabled: { opacity: 0.55 },
}));
