/**
 * Contextual tips (Phase 15, D6 "coach marks"): one small callout at a time on the dashboard,
 * pointing at the floating AI button, chat, search or "Customize". "Got it" marks the tip seen on
 * the server (`onboarding.seen_tips`); tips are replayed with the onboarding from Help & support.
 */
import { ArrowDownRight, ArrowUpRight, Lightbulb } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { useOnboardingAction, usePreferences } from '@/features/preferences/queries';
import type { AppRole } from '@/features/shell/routes';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { INTRO_TIP } from './IntroSlides';

export type CoachTip = 'customize' | 'search' | 'ai_button' | 'chat';

/** Which tips apply, in order; the AI tip only for advocates who may use the assistant. */
export function tipsFor(role: AppRole, canAi: boolean): CoachTip[] {
  return role === 'advocate' ? ['customize', 'search', ...(canAi ? (['ai_button'] as CoachTip[]) : []), 'chat'] : ['search', 'customize', 'chat'];
}

const POINTS: Record<CoachTip, 'up' | 'down'> = { customize: 'up', search: 'up', ai_button: 'down', chat: 'down' };

export function CoachMarks({ role }: { role: AppRole }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const preferences = usePreferences();
  const action = useOnboardingAction();
  const state = preferences.data?.onboarding;
  if (!state || state.completed_at) return null;
  // After the intro (never on top of it).
  if (!state.seen_tips.includes(INTRO_TIP)) return null;
  const tip = tipsFor(role, Boolean(user?.permissions.includes('ai.assistant.use'))).find((key) => !state.seen_tips.includes(key));
  if (!tip) return null;
  const Arrow = POINTS[tip] === 'up' ? ArrowUpRight : ArrowDownRight;

  return (
    <View style={styles.tip} accessibilityRole="alert" accessibilityLiveRegion="polite" testID={`coach-${tip}`}>
      <View style={styles.icon}>
        <Lightbulb size={tokens.iconSize.md} color={tokens.color.accentStrong} />
      </View>
      <View style={styles.text}>
        <Text variant="label" weight="semibold">
          {t(`onboarding.tips.${tip}.title`)}
        </Text>
        <Text variant="small">{t(`onboarding.tips.${tip}.body`)}</Text>
        <Button title={t('onboarding.tips.gotIt')} variant="ghost" size="sm" onPress={() => action.mutate({ action: 'seen', tip })} style={styles.alignStart} testID="coach-got-it" />
      </View>
      <Arrow size={tokens.iconSize.md} color={tokens.color.accentStrong} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tip: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: tokens.space.sm + 4,
      padding: tokens.space.md,
      borderRadius: tokens.radius.card,
      borderWidth: 1,
      borderColor: tokens.color.secondary,
      backgroundColor: tokens.color.accentSoft,
    },
    icon: { paddingTop: tokens.space.xxs },
    text: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
    alignStart: { alignSelf: 'flex-start', marginLeft: -tokens.space.sm },
  }),
);
