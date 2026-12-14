/**
 * Getting-started checklist on the dashboard (Phase 15, D6): progress, the steps with links to the
 * real screens, hide (dismiss) and, once everything is done, finish. Resumed or replayed from
 * Help & support. Steps finish through real actions; nothing is created for the person.
 */
import { router } from 'expo-router';
import { ChevronRight, Circle, CircleCheck, Rocket } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, IconTile } from '@/components/ui';
import { useOnboardingAction, usePreferences } from '@/features/preferences/queries';
import type { AppRole } from '@/features/shell/routes';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import type { OnboardingStep } from '@/features/preferences/types';

import { stepHref } from './steps';

export function OnboardingChecklist({ role }: { role: AppRole }) {
  const { t } = useTranslation();
  const preferences = usePreferences();
  const action = useOnboardingAction();
  const state = preferences.data?.onboarding;
  if (!state || state.dismissed_at || state.completed_at || state.steps.length === 0) return null;

  const { done, total } = state.progress;
  const percent = total === 0 ? 100 : Math.round((done / total) * 100);
  const progress = t('onboarding.checklist.progress', { done, total });
  const complete = done >= total;
  const next = state.steps.find((step) => !step.done);

  /** Opens the step's screen; a `seen` step is marked seen (an `action` step finishes through the real action). */
  const open = (step: OnboardingStep) => {
    const href = stepHref(step.key, role);
    if (step.kind === 'seen' && !step.done) action.mutate({ action: 'seen', tip: step.key });
    if (href) router.push(href);
  };

  return (
    <Card padding="lg" testID="onboarding-checklist">
      <View style={styles.head}>
        <IconTile icon={Rocket} tone="accent" size="sm" />
        <View style={styles.flex}>
          <Text variant="heading" accessibilityRole="header">
            {t('onboarding.checklist.title')}
          </Text>
          <Text variant="small">{complete ? t('onboarding.checklist.allDone') : t('onboarding.checklist.description')}</Text>
        </View>
      </View>
      <View style={styles.progressRow}>
        <Text variant="label">{progress}</Text>
        <Text variant="small">{percent}%</Text>
      </View>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={t('onboarding.checklist.title')}
        accessibilityValue={{ min: 0, max: total, now: done, text: progress }}
        testID="onboarding-progress"
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <View>
        {state.steps.map((step, index) => {
          const label = t(`onboarding.steps.${role}.${step.key}`, { defaultValue: step.key });
          const href = stepHref(step.key, role);
          // A `seen` step without a screen (e.g. the welcome) is marked seen when tapped.
          const tappable = Boolean(href) || (step.kind === 'seen' && !step.done);
          return (
            <Pressable
              key={step.key}
              accessibilityRole={href ? 'link' : tappable ? 'button' : 'text'}
              accessibilityLabel={`${label} (${step.done ? t('dashboard.setup.done') : t('dashboard.setup.todo')})`}
              accessibilityState={{ checked: step.done }}
              disabled={!tappable}
              onPress={() => open(step)}
              style={({ pressed }) => [styles.step, index > 0 && styles.divider, pressed && styles.pressed]}
              testID={`onboarding-step-${step.key}`}
            >
              {step.done ? <CircleCheck size={tokens.iconSize.md} color={tokens.color.successStrong} /> : <Circle size={tokens.iconSize.md} color={tokens.color.muted} />}
              <Text variant="small" tone={step.done ? 'muted' : 'default'} weight={next?.key === step.key ? 'semibold' : 'regular'} style={styles.flex}>
                {label}
              </Text>
              {href && !step.done ? <ChevronRight size={tokens.iconSize.sm + 2} color={tokens.color.muted} /> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.actions}>
        {complete ? (
          <Button title={t('onboarding.checklist.finish')} size="sm" onPress={() => action.mutate({ action: 'complete' })} testID="onboarding-finish" />
        ) : next && stepHref(next.key, role) ? (
          <Button title={t('onboarding.checklist.continue')} size="sm" onPress={() => open(next)} testID="onboarding-continue" />
        ) : null}
        <Button title={t('onboarding.checklist.hide')} variant="ghost" size="sm" onPress={() => action.mutate({ action: 'dismiss' })} testID="onboarding-dismiss" />
      </View>
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm + 4 },
    flex: { flex: 1, minWidth: 0 },
    progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    track: { height: tokens.space.sm, borderRadius: tokens.radius.pill, backgroundColor: tokens.color.surfaceMuted, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: tokens.radius.pill, backgroundColor: tokens.color.primary },
    step: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2, minHeight: tokens.layout.touchTarget, borderRadius: tokens.radius.control },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
    pressed: { backgroundColor: tokens.color.primarySoft },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  }),
);
