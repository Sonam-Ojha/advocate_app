/**
 * The floating buttons of a role area (Phase 14, D7; Phase 15, D9), drawn over the tabs: the
 * Legal AI button for advocates who may use it (Gmail-style, in the accent purple, on the home
 * screen only) and, stacked above it, the focused screen's own action (e.g. "New chat"). Both
 * hide in an open conversation, while the keyboard is open and while a screen is in an edit mode (its header action is
 * active, e.g. customizing the dashboard, so nothing covers the controls at the right edge); positions only from fabLayout().
 */
import { router, usePathname } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { FloatingActionButton } from '@/components/ui/FloatingActionButton';
import { aiRoutes } from '@/features/ai/routes';
import { useAuth } from '@/features/auth/context';
import { featureEnabled } from '@/features/auth/featureAccess';
import { useKeyboardVisible } from '@/lib/keyboard';
import { useDeviceLayout } from '@/navigation/deviceLayout';

import { fabLayout, useScreenAction } from './fab';
import { useHeaderActionValue } from './headerAction';
import type { AppRole } from './routes';

const AI_PERMISSION = 'ai.assistant.use';
/** Chat paths that are lists or forms, not a conversation. */
const CHAT_PAGES = new Set(['new', 'settings', 'community', 'groups']);

/** True on an open conversation (`/advocate/chat/<uuid>` and its info page). */
export function isConversationPath(pathname: string, role: AppRole): boolean {
  const prefix = `/${role}/chat/`;
  if (!pathname.startsWith(prefix)) return false;
  const first = pathname.slice(prefix.length).split('/')[0];
  return first !== '' && !CHAT_PAGES.has(first);
}

export function FloatingActions({ role }: { role: AppRole }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const pathname = usePathname();
  const layout = useDeviceLayout();
  const insets = useSafeAreaInsets();
  const action = useScreenAction();
  const keyboard = useKeyboardVisible();
  const editing = useHeaderActionValue()?.active === true;

  // The Legal AI button lives on the home screen only (owner request 2026-12-17).
  const atHome = pathname === `/${role}`;
  const conversation = isConversationPath(pathname, role);
  // The tablet chat shows the conversation beside the list: nothing may cover its composer.
  const split = pathname === `/${role}/chat` && layout.columns > 1;
  const hidden = keyboard || conversation || split || editing;
  // Phase 16: not when the server switched the assistant off for this person (auth/me `features.ai_assistant`).
  const showAi = role === 'advocate' && Boolean(user?.permissions.includes(AI_PERMISSION)) && featureEnabled(user, 'ai_assistant') && atHome && !hidden;
  const showAction = action !== null && !hidden;
  const frames = fabLayout({ navigation: layout.navigation, insetBottom: insets.bottom, insetRight: insets.right, showAi, showAction });

  if (!frames.ai && !frames.action) return null;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill} testID="floating-actions">
      {frames.action && action ? <FloatingActionButton frame={frames.action} icon={action.icon} label={action.label} onPress={action.onPress} tone="primary" extended={action.extended} testID={action.testID ?? 'fab-action'} /> : null}
      {frames.ai ? <FloatingActionButton frame={frames.ai} icon={Sparkles} label={t('shell.fab.ai')} onPress={() => router.push(aiRoutes.home)} tone="ai" testID="fab-ai" /> : null}
    </View>
  );
}
