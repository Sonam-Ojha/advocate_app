/**
 * Edit mode of the dashboard (Phase 15, D3, D4): show or hide each widget, move it up, down or to
 * the top (buttons, so it works with screen readers and switch access), pick and order the quick
 * actions, reset to the default, and save with PATCH /account/preferences. Widgets the person may
 * not use stay in the list, marked locked with the server's reason.
 */
import { ArrowDown, ArrowUp, ChevronsUp, Lock, RotateCcw, Save, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, ConfirmDialog, useToast } from '@/components/ui';
import { useResetPreferences, useUpdatePreferences } from '@/features/preferences/queries';
import type { DashboardWidgetPreference, Preferences } from '@/features/preferences/types';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { layoutBody, moveItem, moveToTop, quickActionChoices, selectedKeys, toggleQuickAction, toggleVisible, type QuickActionChoice } from './customize';

function MoveButton({ label, icon: Icon, onPress, disabled, testID }: { label: string; icon: typeof ArrowUp; onPress: () => void; disabled: boolean; testID: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.move, pressed && styles.movePressed, disabled && styles.moveDisabled]}
      testID={testID}
    >
      <Icon size={tokens.iconSize.md} color={disabled ? tokens.color.muted : tokens.color.primary} />
    </Pressable>
  );
}

export function DashboardCustomizer({
  preferences,
  registry,
  withQuickActions,
  onDone,
}: {
  preferences: Preferences;
  /** Widget keys this app can draw for the role (unknown keys from a newer server are skipped). */
  registry: readonly string[];
  withQuickActions: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const update = useUpdatePreferences();
  const reset = useResetPreferences();
  const [widgets, setWidgets] = useState<DashboardWidgetPreference[]>(() => preferences.dashboard.widgets.filter((widget) => registry.includes(widget.key)));
  const [actions, setActions] = useState<QuickActionChoice[]>(() => quickActionChoices(preferences.quick_actions.selected, preferences.quick_actions.catalogue));
  const [confirm, setConfirm] = useState<'dashboard' | 'quick_actions' | null>(null);
  const title = (key: string) => t(`customize.widgets.${key}`, { defaultValue: key });
  const actionTitle = (key: string) => t(`dashboard.quickActions.${key}`, { defaultValue: key });
  const selectedCount = actions.filter((item) => item.selected).length;

  const save = () => {
    const body = withQuickActions ? { dashboard: layoutBody(widgets), quick_actions: { selected: selectedKeys(actions) } } : { dashboard: layoutBody(widgets) };
    update.mutate(body, {
      onSuccess: () => {
        toast.show({ message: t('customize.saved'), tone: 'success' });
        onDone();
      },
      onError: () => toast.show({ message: t('customize.saveFailed'), tone: 'danger' }),
    });
  };

  const doReset = (section: 'dashboard' | 'quick_actions') => {
    reset.mutate(section, {
      onSuccess: (next) => {
        setConfirm(null);
        if (section === 'dashboard') setWidgets(next.dashboard.widgets.filter((widget) => registry.includes(widget.key)));
        else setActions(quickActionChoices(next.quick_actions.selected, next.quick_actions.catalogue));
        toast.show({ message: t(section === 'dashboard' ? 'customize.resetDone' : 'customize.resetActionsDone'), tone: 'success' });
      },
      onError: () => {
        setConfirm(null);
        toast.show({ message: t('customize.saveFailed'), tone: 'danger' });
      },
    });
  };

  return (
    <View style={styles.wrap} testID="dashboard-customizer">
      <Card padding="lg">
        <Text variant="heading" accessibilityRole="header">
          {t('customize.title')}
        </Text>
        <Text variant="small">{t('customize.description')}</Text>
        <View accessibilityRole="list">
          {widgets.map((widget, index) => {
            const name = title(widget.key);
            return (
              <View key={widget.key} style={[styles.row, index > 0 && styles.divider]} testID={`customize-widget-${widget.key}`}>
                <View style={styles.rowText}>
                  <Text weight="semibold" numberOfLines={2}>
                    {name}
                  </Text>
                  {!widget.available ? (
                    <View style={styles.lockLine}>
                      <Lock size={tokens.iconSize.sm - 2} color={tokens.color.muted} />
                      <Text variant="caption">{t(`customize.reasons.${widget.reason ?? 'other'}`, { defaultValue: t('customize.reasons.other') })}</Text>
                    </View>
                  ) : null}
                </View>
                <MoveButton label={t('customize.moveTop', { name })} icon={ChevronsUp} disabled={index === 0} onPress={() => setWidgets((list) => moveToTop(list, widget.key))} testID={`move-top-${widget.key}`} />
                <MoveButton label={t('customize.moveUp', { name })} icon={ArrowUp} disabled={index === 0} onPress={() => setWidgets((list) => moveItem(list, widget.key, -1))} testID={`move-up-${widget.key}`} />
                <MoveButton
                  label={t('customize.moveDown', { name })}
                  icon={ArrowDown}
                  disabled={index === widgets.length - 1}
                  onPress={() => setWidgets((list) => moveItem(list, widget.key, 1))}
                  testID={`move-down-${widget.key}`}
                />
                <Switch
                  accessibilityLabel={t('customize.show', { name })}
                  value={widget.visible}
                  onValueChange={() => setWidgets((list) => toggleVisible(list, widget.key))}
                  trackColor={{ true: tokens.color.primary, false: tokens.color.borderStrong }}
                  thumbColor={tokens.color.surface}
                  testID={`toggle-${widget.key}`}
                />
              </View>
            );
          })}
        </View>
        <Button title={t('customize.reset')} icon={RotateCcw} variant="ghost" size="sm" onPress={() => setConfirm('dashboard')} style={styles.alignStart} testID="customize-reset" />
      </Card>

      {withQuickActions ? (
        <Card padding="lg" testID="customize-quick-actions">
          <Text variant="heading" accessibilityRole="header">
            {t('customize.quickActionsTitle')}
          </Text>
          <Text variant="small">{t('customize.quickActionsDescription', { count: selectedCount })}</Text>
          {actions.map((item, index) => {
            const name = actionTitle(item.key);
            const firstOfSelected = index === 0;
            const lastOfSelected = index === selectedCount - 1;
            return (
              <View key={item.key} style={[styles.row, index > 0 && styles.divider]} testID={`customize-action-${item.key}`}>
                <View style={styles.rowText}>
                  <Text weight={item.selected ? 'semibold' : 'regular'}>{name}</Text>
                  {!item.available ? <Badge label={t(`customize.reasons.${item.reason ?? 'other'}`, { defaultValue: t('customize.reasons.other') })} /> : null}
                </View>
                {item.selected ? (
                  <>
                    <MoveButton label={t('customize.moveUp', { name })} icon={ArrowUp} disabled={firstOfSelected} onPress={() => setActions((list) => moveItem(list, item.key, -1))} testID={`action-up-${item.key}`} />
                    <MoveButton label={t('customize.moveDown', { name })} icon={ArrowDown} disabled={lastOfSelected} onPress={() => setActions((list) => moveItem(list, item.key, 1))} testID={`action-down-${item.key}`} />
                  </>
                ) : null}
                <Switch
                  accessibilityLabel={t('customize.include', { name })}
                  value={item.selected}
                  onValueChange={() => setActions((list) => toggleQuickAction(list, item.key))}
                  trackColor={{ true: tokens.color.primary, false: tokens.color.borderStrong }}
                  thumbColor={tokens.color.surface}
                  testID={`toggle-action-${item.key}`}
                />
              </View>
            );
          })}
          <Button title={t('customize.resetActions')} icon={RotateCcw} variant="ghost" size="sm" onPress={() => setConfirm('quick_actions')} style={styles.alignStart} testID="customize-reset-actions" />
        </Card>
      ) : null}

      <View style={styles.footer}>
        <Button title={t('customize.cancel')} icon={X} variant="secondary" onPress={onDone} disabled={update.isPending} testID="customize-cancel" />
        <Button title={t('customize.save')} icon={Save} onPress={save} loading={update.isPending} testID="customize-save" />
      </View>

      <ConfirmDialog
        visible={confirm !== null}
        title={t(confirm === 'quick_actions' ? 'customize.resetActionsTitle' : 'customize.resetTitle')}
        message={t(confirm === 'quick_actions' ? 'customize.resetActionsBody' : 'customize.resetBody')}
        confirmLabel={t('customize.resetConfirm')}
        destructive
        loading={reset.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && doReset(confirm)}
        testID="customize-reset-dialog"
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: tokens.space.md },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, paddingVertical: tokens.space.sm },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
    rowText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    lockLine: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
    move: { width: tokens.layout.touchTarget - 4, height: tokens.layout.touchTarget - 4, borderRadius: tokens.radius.control, alignItems: 'center', justifyContent: 'center' },
    movePressed: { backgroundColor: tokens.color.primarySoft },
    moveDisabled: { opacity: 0.4 },
    alignStart: { alignSelf: 'flex-start' },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: tokens.space.sm },
  }),
);
