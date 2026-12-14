import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { CalendarDays, Clock, X, type LucideIcon } from 'lucide-react-native';
import { createElement, useState, type CSSProperties } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatDayWithWeekday, formatTime, fromIsoDate, fromTime, isIsoDate, isTime, toIsoDate, toTime } from '@/lib/dates';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';
import { Button } from './Button';
import { themedStyles } from '@/theme/themedStyles';

type Mode = 'date' | 'time';

interface PickerFieldProps {
  label: string;
  /** `YYYY-MM-DD` (date) or `HH:MM` (time); '' when empty. */
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  /** Shows a clear button when a value is set. */
  optional?: boolean;
  disabled?: boolean;
  /** Earliest / latest selectable date (YYYY-MM-DD), dates only. */
  minimumDate?: string;
  maximumDate?: string;
  testID?: string;
}

/** Date field: native date picker on iOS / Android, the browser's date input on the web. Value `YYYY-MM-DD`. */
export function DateField(props: PickerFieldProps) {
  return <PickerField {...props} mode="date" />;
}

/** Time field (24-hour value `HH:MM`): native time picker on iOS / Android, the browser's time input on the web. */
export function TimeField(props: Omit<PickerFieldProps, 'minimumDate' | 'maximumDate'>) {
  return <PickerField {...props} mode="time" />;
}

function PickerField({ mode, label, value, onChange, hint, error, optional, disabled, minimumDate, maximumDate, testID }: PickerFieldProps & { mode: Mode }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const Icon: LucideIcon = mode === 'date' ? CalendarDays : Clock;
  const shownError = error ?? webError ?? undefined;
  const display =
    mode === 'date'
      ? formatDayWithWeekday(value, i18n.language)
      : formatTime(value, i18n.language);

  const pickerValue = (mode === 'date' ? fromIsoDate(value) : fromTime(value)) ?? defaultValue(mode, minimumDate);
  const min = fromIsoDate(minimumDate) ?? undefined;
  const max = fromIsoDate(maximumDate) ?? undefined;
  const commit = (date: Date) => onChange(mode === 'date' ? toIsoDate(date) : toTime(date));

  const openPicker = () => {
    if (disabled) return;
    if (Platform.OS === 'android') {
      // Android shows its own dialog; nothing is rendered in the layout.
      DateTimePickerAndroid.open({
        value: pickerValue,
        mode,
        is24Hour: false,
        minimumDate: mode === 'date' ? min : undefined,
        maximumDate: mode === 'date' ? max : undefined,
        onChange: (event: DateTimePickerEvent, date?: Date) => {
          if (event.type === 'set' && date) commit(date);
        },
      });
      return;
    }
    setOpen((current) => !current);
  };

  if (Platform.OS === 'web') {
    return (
      <View style={styles.field}>
        <Text variant="label">{label}</Text>
        <WebInput
          mode={mode}
          label={label}
          value={value}
          disabled={disabled}
          invalid={Boolean(shownError)}
          min={mode === 'date' ? minimumDate : undefined}
          max={mode === 'date' ? maximumDate : undefined}
          language={i18n.language}
          testID={testID}
          onChange={(next) => {
            // Browsers without a native picker fall back to a text box: only accept full values.
            const valid = next === '' || (mode === 'date' ? isIsoDate(next) : isTime(next));
            setWebError(valid ? null : mode === 'date' ? t('ui.picker.invalidDate') : t('ui.picker.invalidTime'));
            if (valid) onChange(next);
          }}
        />
        <Feedback error={shownError} hint={hint} />
      </View>
    );
  }

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={{ text: display || t(mode === 'date' ? 'ui.picker.noDate' : 'ui.picker.noTime') }}
          accessibilityHint={shownError ?? hint}
          accessibilityState={{ disabled: Boolean(disabled), expanded: open }}
          disabled={disabled}
          onPress={openPicker}
          testID={testID}
          style={[
            styles.control,
            { borderColor: shownError ? tokens.color.danger : open ? tokens.color.primary : tokens.color.border },
            disabled && styles.disabled,
          ]}
        >
          <Icon size={18} color={disabled ? tokens.color.muted : tokens.color.primary} />
          <Text tone={display ? 'default' : 'muted'} style={styles.value} numberOfLines={1}>
            {display || t(mode === 'date' ? 'ui.picker.chooseDate' : 'ui.picker.chooseTime')}
          </Text>
        </Pressable>
        {optional && value && !disabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ui.picker.clear', { label })}
            hitSlop={tokens.space.xs}
            onPress={() => {
              setOpen(false);
              onChange('');
            }}
            style={({ pressed }) => [styles.clear, pressed && styles.clearPressed]}
          >
            <X size={18} color={tokens.color.muted} />
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <View style={styles.inline}>
          <DateTimePicker
            value={pickerValue}
            mode={mode}
            display={mode === 'date' ? 'inline' : 'spinner'}
            minimumDate={mode === 'date' ? min : undefined}
            maximumDate={mode === 'date' ? max : undefined}
            locale={i18n.language === 'hi' ? 'hi-IN' : 'en-IN'}
            accentColor={tokens.color.primary}
            textColor={tokens.color.foreground}
            themeVariant="light"
            testID={`${mode}-picker`}
            onChange={(event: DateTimePickerEvent, date?: Date) => {
              if (event.type === 'set' && date) commit(date);
            }}
          />
          <Button title={t('ui.picker.done')} variant="secondary" size="sm" onPress={() => setOpen(false)} style={styles.done} />
        </View>
      ) : null}
      <Feedback error={shownError} hint={hint} />
    </View>
  );
}

/** Today (or the earliest allowed date) as the picker's starting point; 10:00 for times. */
function defaultValue(mode: Mode, minimumDate?: string): Date {
  if (mode === 'time') return fromTime('10:00') ?? new Date();
  const today = fromIsoDate(toIsoDate(new Date())) ?? new Date();
  const min = fromIsoDate(minimumDate);
  return min && min > today ? min : today;
}

function Feedback({ error, hint }: { error?: string; hint?: string }) {
  if (error) {
    return (
      <Text variant="small" tone="danger">
        {error}
      </Text>
    );
  }
  return hint ? <Text variant="small">{hint}</Text> : null;
}

/**
 * The browser's own date / time input (react-native-web renders DOM elements),
 * styled like TextField. Only rendered on the web.
 */
function WebInput({
  mode,
  label,
  value,
  onChange,
  disabled,
  invalid,
  min,
  max,
  language,
  testID,
}: {
  mode: Mode;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid: boolean;
  min?: string;
  max?: string;
  language: string;
  testID?: string;
}) {
  const [focused, setFocused] = useState(false);
  const style: CSSProperties = {
    boxSizing: 'border-box',
    width: '100%',
    minHeight: tokens.layout.controlHeight,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: invalid ? tokens.color.danger : focused ? tokens.color.primary : tokens.color.border,
    borderRadius: tokens.radius.control,
    paddingLeft: tokens.space.sm + 4,
    paddingRight: tokens.space.sm + 4,
    backgroundColor: disabled ? tokens.color.surfaceMuted : tokens.color.surface,
    color: tokens.color.foreground,
    fontSize: tokens.fontSize.md,
    fontFamily: fontFamilyFor('regular', language),
    outline: 'none',
  };
  return createElement('input', {
    type: mode,
    value,
    min,
    max,
    disabled,
    'aria-label': label,
    'aria-invalid': invalid || undefined,
    'data-testid': testID,
    placeholder: mode === 'date' ? 'YYYY-MM-DD' : 'HH:MM',
    style,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  });
}

const styles = themedStyles(() => StyleSheet.create({
  field: { gap: tokens.space.xs + 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  control: {
    flex: 1,
    minHeight: tokens.layout.controlHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    borderWidth: 1,
    borderRadius: tokens.radius.control,
    paddingHorizontal: tokens.space.sm + 4,
    backgroundColor: tokens.color.surface,
  },
  disabled: { backgroundColor: tokens.color.surfaceMuted },
  value: { flex: 1 },
  clear: {
    width: tokens.layout.touchTarget,
    height: tokens.layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
  },
  clearPressed: { backgroundColor: tokens.color.surfaceMuted },
  inline: {
    gap: tokens.space.sm,
    padding: tokens.space.sm,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: tokens.color.border,
    backgroundColor: tokens.color.surface,
  },
  done: { alignSelf: 'flex-end' },
}));
