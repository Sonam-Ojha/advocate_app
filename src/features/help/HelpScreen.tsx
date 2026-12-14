/**
 * Help & support (Phase 15, D13): translated help topics (static and honest), the support email
 * from the public configuration when one is set, the community guidelines (advocates), and
 * replaying or resuming the onboarding. Phase 16: support tickets and feedback inside the app.
 */
import { Link, router, Stack } from 'expo-router';
import { ChevronDown, ChevronUp, CircleHelp, Lightbulb, LifeBuoy, Mail, PlayCircle, RotateCcw, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, Notice, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { useBranding } from '@/features/branding/context';
import { requestIntroReplay } from '@/features/onboarding/steps';
import { Section } from '@/features/practice/components';
import { feedbackRoutes } from '@/features/feedback/routes';
import { useOnboardingAction, usePreferences } from '@/features/preferences/queries';
import { roleOf, shellRoutes } from '@/features/shell/routes';
import { supportRoutes } from '@/features/support/routes';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

export const HELP_TOPICS = {
  advocate: ['getting_started', 'cases_clients', 'hearings', 'documents', 'legal_ai', 'chat', 'finance', 'subscription', 'privacy'],
  client: ['getting_started', 'cases', 'documents', 'chat', 'fees', 'privacy'],
} as const;

const GUIDELINES = ['respect', 'no_client_details', 'no_advice', 'report'] as const;

function Topic({ id, role }: { id: string; role: 'advocate' | 'client' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const title = t(`help.topics.${role}.${id}.title`);
  return (
    <View style={styles.topic}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.topicHead, pressed && styles.pressed]}
        testID={`help-topic-${id}`}
      >
        <Text weight="semibold" style={styles.flex}>
          {title}
        </Text>
        {open ? <ChevronUp size={tokens.iconSize.md} color={tokens.color.muted} /> : <ChevronDown size={tokens.iconSize.md} color={tokens.color.muted} />}
      </Pressable>
      {open ? (
        <Text variant="small" style={styles.topicBody} testID={`help-topic-${id}-body`}>
          {t(`help.topics.${role}.${id}.body`)}
        </Text>
      ) : null}
    </View>
  );
}

export function HelpScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { supportEmail, appName } = useBranding();
  const layout = useDeviceLayout();
  const toast = useToast();
  const preferences = usePreferences();
  const onboarding = useOnboardingAction();
  const role = roleOf(user);
  if (!role) return null;
  const state = preferences.data?.onboarding;

  const replay = () => {
    onboarding.mutate(
      { action: 'replay' },
      {
        onSuccess: () => {
          requestIntroReplay();
          router.navigate(shellRoutes(role).home);
        },
        onError: () => toast.show({ message: t('help.onboarding.failed'), tone: 'danger' }),
      },
    );
  };

  const resume = () => {
    onboarding.mutate(
      { action: 'resume' },
      {
        onSuccess: () => {
          toast.show({ message: t('help.onboarding.resumed'), tone: 'success' });
          router.navigate(shellRoutes(role).home);
        },
        onError: () => toast.show({ message: t('help.onboarding.failed'), tone: 'danger' }),
      },
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']} testID="help-screen">
      <Stack.Screen options={{ title: t('help.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          <Section title={t('help.topicsTitle')} description={t('help.topicsDescription', { app: appName })} testID="help-topics">
            <View>
              {HELP_TOPICS[role].map((id) => (
                <Topic key={id} id={id} role={role} />
              ))}
            </View>
          </Section>

          <Section title={t('help.onboarding.title')} description={t('help.onboarding.description')} testID="help-onboarding">
            {state?.dismissed_at && !state.completed_at ? (
              <Button title={t('help.onboarding.resume')} icon={RotateCcw} variant="secondary" onPress={resume} loading={onboarding.isPending} testID="help-resume" />
            ) : null}
            <Button title={t('help.onboarding.replay')} icon={PlayCircle} onPress={replay} loading={onboarding.isPending} testID="help-replay" />
          </Section>

          {role === 'advocate' ? (
            <Section title={t('help.guidelines.title')} description={t('help.guidelines.description')} testID="help-guidelines">
              {GUIDELINES.map((key) => (
                <View key={key} style={styles.guideline}>
                  <ShieldCheck size={tokens.iconSize.sm + 2} color={tokens.color.successStrong} />
                  <Text variant="small" style={styles.flex}>
                    {t(`help.guidelines.items.${key}`)}
                  </Text>
                </View>
              ))}
            </Section>
          ) : null}

          <Card padding="lg" testID="help-contact">
            <View style={styles.contactHead}>
              <CircleHelp size={tokens.iconSize.md} color={tokens.color.primary} />
              <Text variant="heading" accessibilityRole="header">
                {t('help.contact.title')}
              </Text>
            </View>
            {supportEmail ? (
              <>
                <Text variant="small">{t('help.contact.email', { email: supportEmail })}</Text>
                <Button
                  title={t('help.contact.write')}
                  icon={Mail}
                  variant="secondary"
                  onPress={() => void Linking.openURL(`mailto:${supportEmail}`)}
                  style={styles.alignStart}
                  testID="help-email"
                />
              </>
            ) : (
              <Notice message={t('help.contact.none')} testID="help-no-email" />
            )}
            <Text variant="small">{t('help.contact.tickets')}</Text>
            <View style={styles.buttons}>
              <Link href={supportRoutes(role).home} asChild>
                <Button title={t('help.contact.openTicket')} icon={LifeBuoy} variant="secondary" testID="help-support" />
              </Link>
              <Link href={feedbackRoutes(role).home} asChild>
                <Button title={t('help.contact.feedback')} icon={Lightbulb} variant="secondary" testID="help-feedback" />
              </Link>
            </View>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: tokens.color.background },
    content: { padding: tokens.space.md, alignItems: 'center' },
    column: { width: '100%', gap: tokens.space.md },
    flex: { flex: 1, minWidth: 0 },
    topic: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
    topicHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.touchTarget + 4, borderRadius: tokens.radius.control },
    topicBody: { paddingBottom: tokens.space.sm + 4 },
    pressed: { backgroundColor: tokens.color.primarySoft },
    guideline: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm },
    contactHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    alignStart: { alignSelf: 'flex-start' },
    buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  }),
);
