import { Minus, Plus, RotateCcw, Save, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice, TimeField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { DeliveryStatusBadge } from '@/features/hearings/components';
import { useCurrentPractice } from '@/features/chambers/queries';
import { useReminderSettings, useSaveReminderSettings } from '@/features/hearings/queries';
import type { ReminderSettingsData, ReminderSettingsValues } from '@/features/hearings/types';
import { ConfirmAction, Pager, QueryState } from '@/features/practice/components';
import { formatTime } from '@/lib/dates';
import { tokens } from '@/theme/tokens';

import { useNotificationDeliveries, useNotificationPreferences, useSaveNotificationPreference } from './queries';
import type { ChannelPreference, NotificationCategory } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

function SettingsCard({ title, description, children, testID }: { title: string; description?: string; children: ReactNode; testID?: string }) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.header}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {description ? <Text variant="small">{description}</Text> : null}
      </View>
      {children}
    </Card>
  );
}

/** Per-category channel switches (GET / PUT /account/notification-preferences). */
export function NotificationPreferencesSection() {
  const { t } = useTranslation();
  const query = useNotificationPreferences();
  const save = useSaveNotificationPreference();

  return (
    <SettingsCard title={t('notifications.preferences.title')} description={t('notifications.preferences.description')} testID="notification-preferences">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {save.isError ? <Notice tone="danger" message={formError(save.error, t('practice.saveError'), t('auth.networkError')) ?? t('practice.saveError')} /> : null}
      {query.data?.categories.map((category) => (
        <View key={category.key} style={styles.category} testID={`preferences-${category.key}`}>
          <View style={styles.header}>
            <Text weight="semibold">{t(`notifications.categories.${category.key}.title`)}</Text>
            <Text variant="small">{t(`notifications.categories.${category.key}.description`)}</Text>
          </View>
          {category.channels.map((channel) => (
            <ChannelSwitch
              key={channel.channel}
              category={category.key}
              channel={channel}
              pending={save.isPending && save.variables?.category === category.key && save.variables.channel === channel.channel}
              onChange={(enabled) => save.mutate({ category: category.key, channel: channel.channel, enabled })}
            />
          ))}
        </View>
      ))}
    </SettingsCard>
  );
}

function ChannelSwitch({
  category,
  channel,
  pending,
  onChange,
}: {
  category: NotificationCategory;
  channel: ChannelPreference;
  pending: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const { t } = useTranslation();
  const label = t(`notifications.channels.${channel.channel}`, { defaultValue: channel.channel });
  const note = channel.locked ? t('notifications.preferences.locked') : !channel.available ? t('notifications.preferences.unavailable') : null;
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text variant="label" tone={channel.available || channel.locked ? 'default' : 'muted'}>
          {label}
        </Text>
        {note ? <Text variant="caption">{note}</Text> : null}
      </View>
      <Switch
        value={channel.locked ? true : channel.available && channel.enabled}
        onValueChange={onChange}
        disabled={channel.locked || !channel.available || pending}
        accessibilityLabel={t('notifications.preferences.switchLabel', { channel: label, category: t(`notifications.categories.${category}.title`) })}
        trackColor={{ true: c.primary, false: c.border }}
        testID={`pref-${category}-${channel.channel}`}
      />
    </View>
  );
}

/** Messages sent to this account, newest first (GET /account/notification-deliveries). */
export function DeliveryHistorySection() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const query = useNotificationDeliveries(page);
  const items = query.data?.items ?? [];
  return (
    <SettingsCard title={t('notifications.history.title')} description={t('notifications.history.description')} testID="delivery-history">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? <Text variant="small">{t('notifications.history.empty')}</Text> : null}
      {items.some((item) => item.status === 'logged') ? <Notice message={t('notifications.history.loggedNote')} testID="logged-note" /> : null}
      {items.map((item, index) => (
        <View key={item.uuid} style={[styles.delivery, index > 0 && styles.divider]} testID={`delivery-${item.uuid}`}>
          <Text weight="medium">{item.title}</Text>
          <View style={styles.inline}>
            <Badge label={t(`notifications.channels.${item.channel}`, { defaultValue: item.channel })} />
            <DeliveryStatusBadge status={item.status} />
          </View>
          <Text variant="caption">
            {[
              formatDateTime(item.delivered_at ?? item.sent_at ?? item.failed_at ?? item.created_at, i18n.language),
              item.error_code ? t(`notifications.errors.${item.error_code}`, { defaultValue: item.error_code }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ))}
      {query.data ? <Pager pagination={query.data.pagination} onChange={setPage} /> : null}
    </SettingsCard>
  );
}

/** Advocates: when hearing reminders go out (GET / PUT / DELETE /reminder-settings). */
export function ReminderSettingsSection() {
  const { t } = useTranslation();
  const query = useReminderSettings();
  // Kept here: the form re-mounts with the saved values, the result notice must survive that.
  const save = useSaveReminderSettings();
  return (
    <SettingsCard title={t('reminderSettings.title')} description={t('reminderSettings.description')} testID="reminder-settings">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {query.data ? <ReminderSettingsForm key={JSON.stringify(query.data.settings)} data={query.data} save={save} /> : null}
    </SettingsCard>
  );
}

function ReminderSettingsForm({ data, save }: { data: ReminderSettingsData; save: ReturnType<typeof useSaveReminderSettings> }) {
  const { t, i18n } = useTranslation();
  const [values, setValues] = useState<ReminderSettingsValues>({
    advocate_days: data.settings.advocate_days,
    client_days: data.settings.client_days,
    send_time: data.settings.send_time,
    client_reminders: data.settings.client_reminders,
  });
  const { can } = useCurrentPractice();
  const errors = fieldErrors(save.error);
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const listError = (key: 'advocate_days' | 'client_days') => errors[key] ?? Object.entries(errors).find(([k]) => k.startsWith(`${key}.`))?.[1];
  // The API reports can_edit for the selected practice; reminders.settings is the Phase 08 permission behind it.
  const editable = data.can_edit && can('reminders.settings');
  const daysText = (days: number[]) => (days.length === 0 ? t('reminderSettings.none') : days.map((d) => t('reminderSettings.dayChip', { count: d })).join(', '));

  if (!editable) {
    return (
      <View style={styles.form}>
        <Notice message={t('reminderSettings.readOnly')} testID="reminder-read-only" />
        <ReadOnlyRow label={t('reminderSettings.advocateDays')} value={daysText(data.settings.advocate_days)} />
        <ReadOnlyRow label={t('reminderSettings.clientDays')} value={data.settings.client_reminders ? daysText(data.settings.client_days) : t('reminderSettings.clientOff')} />
        <ReadOnlyRow label={t('reminderSettings.sendTime')} value={formatTime(data.settings.send_time, i18n.language)} />
        <Text variant="caption">{t('reminderSettings.timezone', { timezone: data.settings.timezone })}</Text>
      </View>
    );
  }

  return (
    <View style={styles.form}>
      {message ? <Notice tone="danger" message={message} /> : null}
      {save.isSuccess ? <Notice tone="success" message={t('reminderSettings.saved')} /> : null}
      {!data.settings.customized ? <Badge label={t('reminderSettings.defaultsBadge')} /> : null}
      <DaysEditor
        label={t('reminderSettings.advocateDays')}
        hint={t('reminderSettings.advocateHint')}
        days={values.advocate_days}
        onChange={(advocate_days) => setValues((v) => ({ ...v, advocate_days }))}
        max={data.limits.max_offsets}
        maxDays={data.limits.max_days_before}
        error={listError('advocate_days')}
        testID="advocate-days"
      />
      <View style={styles.switchRow}>
        <Text variant="label" style={styles.flex}>
          {t('reminderSettings.clientReminders')}
        </Text>
        <Switch
          value={values.client_reminders}
          onValueChange={(client_reminders) => setValues((v) => ({ ...v, client_reminders }))}
          accessibilityLabel={t('reminderSettings.clientReminders')}
          trackColor={{ true: c.primary, false: c.border }}
          testID="client-reminders"
        />
      </View>
      {values.client_reminders ? (
        <DaysEditor
          label={t('reminderSettings.clientDays')}
          hint={t('reminderSettings.clientHint')}
          days={values.client_days}
          onChange={(client_days) => setValues((v) => ({ ...v, client_days }))}
          max={data.limits.max_offsets}
          maxDays={data.limits.max_days_before}
          error={listError('client_days')}
          testID="client-days"
        />
      ) : null}
      <TimeField
        label={t('reminderSettings.sendTime')}
        value={values.send_time}
        onChange={(send_time) => setValues((v) => ({ ...v, send_time: send_time || v.send_time }))}
        error={errors.send_time}
        hint={t('reminderSettings.timezone', { timezone: data.settings.timezone })}
        testID="send-time"
      />
      <View style={styles.inline}>
        <Button title={t('reminderSettings.save')} icon={Save} loading={save.isPending && save.variables !== null} onPress={() => save.mutate(values)} testID="save-reminders" />
        {data.settings.customized ? (
          <ConfirmAction
            label={t('reminderSettings.reset')}
            question={t('reminderSettings.resetConfirm', {
              advocate: daysText(data.defaults.advocate_days),
              client: daysText(data.defaults.client_days),
              time: formatTime(data.defaults.send_time, i18n.language),
            })}
            confirmLabel={t('reminderSettings.reset')}
            icon={RotateCcw}
            pending={save.isPending && save.variables === null}
            onConfirm={() => save.mutate(null)}
          />
        ) : null}
      </View>
    </View>
  );
}

function ReadOnlyRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.header}>
      <Text variant="caption">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

/**
 * Days-before list: chosen days as removable chips (largest first) and a
 * stepper to add another (1 … maxDays, at most `max` entries, no duplicates).
 */
export function DaysEditor({
  label,
  hint,
  days,
  onChange,
  max,
  maxDays,
  error,
  testID,
}: {
  label: string;
  hint?: string;
  days: number[];
  onChange: (days: number[]) => void;
  max: number;
  maxDays: number;
  error?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const firstFree = (from: number, taken: number[]) => {
    for (let d = from; d <= maxDays; d++) if (!taken.includes(d)) return d;
    for (let d = 1; d < from; d++) if (!taken.includes(d)) return d;
    return from;
  };
  const [next, setNext] = useState(() => firstFree(1, days));
  const full = days.length >= max;
  const duplicate = days.includes(next);
  const sorted = [...days].sort((a, b) => b - a);

  return (
    <View style={styles.daysField} testID={testID}>
      <Text variant="label">{label}</Text>
      <View style={styles.inline} accessibilityLabel={label}>
        {sorted.length === 0 ? <Text variant="small">{t('reminderSettings.none')}</Text> : null}
        {sorted.map((day) => (
          <View key={day} style={styles.chip}>
            <Text variant="label" tone="primary">
              {t('reminderSettings.dayChip', { count: day })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('reminderSettings.removeDay', { count: day })}
              hitSlop={tokens.space.sm}
              onPress={() => onChange(days.filter((d) => d !== day))}
            >
              <X size={16} color={c.primary} />
            </Pressable>
          </View>
        ))}
      </View>
      {!full ? (
        <View style={styles.inline}>
          <StepButton icon={Minus} label={t('reminderSettings.fewer')} disabled={next <= 1} onPress={() => setNext((n) => Math.max(1, n - 1))} />
          <Text weight="semibold" style={styles.stepValue} accessibilityLiveRegion="polite">
            {t('reminderSettings.dayChip', { count: next })}
          </Text>
          <StepButton icon={Plus} label={t('reminderSettings.more')} disabled={next >= maxDays} onPress={() => setNext((n) => Math.min(maxDays, n + 1))} />
          <Button
            title={t('reminderSettings.add')}
            variant="secondary"
            size="sm"
            disabled={duplicate}
            accessibilityLabel={t('reminderSettings.addDay', { count: next })}
            onPress={() => {
              const updated = [...days, next];
              onChange(updated);
              setNext(firstFree(next, updated));
            }}
          />
        </View>
      ) : (
        <Text variant="small">{t('reminderSettings.maxReached', { count: max })}</Text>
      )}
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

function StepButton({ icon: Icon, label, disabled, onPress }: { icon: typeof Plus; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.stepPressed, disabled && styles.stepDisabled]}
    >
      <Icon size={18} color={disabled ? c.muted : c.primary} />
    </Pressable>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  header: { gap: tokens.space.xxs },
  flex: { flex: 1, gap: tokens.space.xxs },
  form: { gap: tokens.space.md },
  category: { gap: tokens.space.sm, paddingTop: tokens.space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.sm },
  delivery: { gap: tokens.space.xs, paddingVertical: tokens.space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  daysField: { gap: tokens.space.xs + 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.xs + 2,
    paddingLeft: tokens.space.sm + 4,
    paddingRight: tokens.space.sm,
    paddingVertical: tokens.space.xs + 2,
    borderRadius: tokens.radius.pill,
    backgroundColor: c.primarySoft,
  },
  step: {
    width: tokens.layout.touchTarget,
    height: tokens.layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  stepPressed: { backgroundColor: c.primarySoft },
  stepDisabled: { backgroundColor: c.surfaceMuted },
  stepValue: { minWidth: 72, textAlign: 'center' },
}));
