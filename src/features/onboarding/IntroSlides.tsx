/**
 * First-run introduction (Phase 15, D6): a short welcome with three or four slides for the
 * person's role, with Skip. Shown once (until replayed from Help & support); seen is saved on the
 * server (`seen` tip `intro`) and on this device, so it never repeats while the request is pending.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bell, Briefcase, CalendarClock, LayoutDashboard, MessagesSquare, Search, Sparkles, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { useBranding } from '@/features/branding/context';
import { useOnboardingAction, usePreferences } from '@/features/preferences/queries';
import type { AppRole } from '@/features/shell/routes';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { consumeIntroReplay, onIntroReplay } from './steps';
import { useReducedMotion } from '@/lib/reducedMotion';

interface Slide {
  key: string;
  icon: LucideIcon;
}

const SLIDES: Record<AppRole, Slide[]> = {
  advocate: [
    { key: 'welcome', icon: LayoutDashboard },
    { key: 'practice', icon: Briefcase },
    { key: 'ai', icon: Sparkles },
    { key: 'find', icon: Search },
  ],
  client: [
    { key: 'welcome', icon: LayoutDashboard },
    { key: 'cases', icon: CalendarClock },
    { key: 'chat', icon: MessagesSquare },
    { key: 'updates', icon: Bell },
  ],
};

export const INTRO_TIP = 'intro';

export function introSeenKey(userUuid: string): string {
  return `lw.introSeen.${userUuid}`;
}

export function IntroHost({ role }: { role: AppRole }) {
  const { user } = useAuth();
  const preferences = usePreferences();
  const onboarding = useOnboardingAction();
  const [seenHere, setSeenHere] = useState<boolean | null>(null);
  const [replay, setReplay] = useState(false);
  const uuid = user?.uuid ?? null;

  useEffect(() => {
    if (!uuid) return;
    let active = true;
    void AsyncStorage.getItem(introSeenKey(uuid))
      .then((value) => {
        if (active) setSeenHere(value === '1');
      })
      .catch(() => {
        if (active) setSeenHere(false);
      });
    return () => {
      active = false;
    };
  }, [uuid]);

  useEffect(
    () =>
      onIntroReplay(() => {
        if (consumeIntroReplay()) setReplay(true);
      }),
    [],
  );

  const state = preferences.data?.onboarding;
  const firstRun = !!state && seenHere === false && !state.seen_tips.includes(INTRO_TIP) && !state.dismissed_at && !state.completed_at;
  const visible = replay || firstRun;

  const close = () => {
    setReplay(false);
    setSeenHere(true);
    if (uuid) void AsyncStorage.setItem(introSeenKey(uuid), '1').catch(() => undefined);
    onboarding.mutate({ action: 'seen', tip: INTRO_TIP });
  };

  if (!visible) return null;
  return <IntroSlides role={role} visible onClose={close} />;
}

export function IntroSlides({ role, visible, onClose }: { role: AppRole; visible: boolean; onClose: () => void }) {
  const reducedMotion = useReducedMotion();
  const { t } = useTranslation();
  const { appName } = useBranding();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const slides = SLIDES[role];
  const slide = slides[index];
  const last = index === slides.length - 1;
  const Icon = slide.icon;

  return (
    <Modal visible={visible} animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + tokens.space.md, paddingBottom: insets.bottom + tokens.space.md }]} testID="onboarding-intro">
        <View style={styles.top}>
          <Text variant="caption" weight="semibold" tone="primary">
            {appName}
          </Text>
          {!last ? <Button title={t('onboarding.intro.skip')} variant="ghost" size="sm" onPress={onClose} testID="intro-skip" /> : null}
        </View>
        <View style={styles.center} accessibilityLiveRegion="polite">
          <View style={styles.icon}>
            <Icon size={tokens.space.xxl} color={tokens.color.primary} />
          </View>
          <Text variant="display" style={styles.text} accessibilityRole="header" testID="intro-title">
            {t(`onboarding.intro.${role}.${slide.key}.title`, { app: appName })}
          </Text>
          <Text variant="muted" style={styles.text}>
            {t(`onboarding.intro.${role}.${slide.key}.body`, { app: appName })}
          </Text>
        </View>
        <View style={styles.dots} accessible accessibilityLabel={t('onboarding.intro.progress', { current: index + 1, total: slides.length })}>
          {slides.map((item, dot) => (
            <View key={item.key} style={[styles.dot, dot === index && styles.dotActive]} />
          ))}
        </View>
        <View style={styles.actions}>
          {index > 0 ? <Button title={t('onboarding.intro.back')} variant="secondary" onPress={() => setIndex(index - 1)} testID="intro-back" /> : null}
          <Button
            title={last ? t('onboarding.intro.start') : t('onboarding.intro.next')}
            onPress={() => (last ? onClose() : setIndex(index + 1))}
            style={styles.primary}
            testID={last ? 'intro-start' : 'intro-next'}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: tokens.color.background, paddingHorizontal: tokens.space.lg, gap: tokens.space.lg },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: tokens.layout.touchTarget },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.space.md, maxWidth: 480, width: '100%', alignSelf: 'center' },
    icon: {
      width: tokens.space.xxl * 2,
      height: tokens.space.xxl * 2,
      borderRadius: tokens.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.color.primarySoft,
    },
    text: { textAlign: 'center' },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: tokens.space.sm },
    dot: { width: tokens.space.sm, height: tokens.space.sm, borderRadius: tokens.radius.pill, backgroundColor: tokens.color.borderStrong },
    dotActive: { width: tokens.space.lg, backgroundColor: tokens.color.primary },
    actions: { flexDirection: 'row', gap: tokens.space.sm, maxWidth: 480, width: '100%', alignSelf: 'center' },
    primary: { flex: 1 },
  }),
);
