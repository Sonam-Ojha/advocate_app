/**
 * Push notifications (Phase 07). Registration only happens where it can
 * really work: a native build (not the web) on a physical device, with an
 * EAS project id configured (`extra.eas.projectId` in the Expo config or
 * EXPO_PUBLIC_EAS_PROJECT_ID). Everywhere else these functions do nothing —
 * no permission prompt, no fake token.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { Href } from 'expo-router';
import { Platform } from 'react-native';

import { env } from '@/config/env';
import { accountRoutes } from '@/features/account/routes';
import { aiRoutes } from '@/features/ai/routes';
import { announcementRoutes } from '@/features/announcements/routes';
import { appealRoutes } from '@/features/appeals/routes';
import { chatRoutes } from '@/features/chat/routes';
import { communityRoutes } from '@/features/community/routes';
import { documentRoutes } from '@/features/documents/routes';
import { feedbackRoutes } from '@/features/feedback/routes';
import { financeRoutes } from '@/features/finance/routes';
import { hearingRoutes, taskRoutes } from '@/features/hearings/routes';
import { networkRoutes } from '@/features/network/routes';
import { practiceRoutes } from '@/features/practice/routes';
import { supportRoutes } from '@/features/support/routes';
import { verificationRoutes } from '@/features/verification/routes';
import { apiRequest } from '@/lib/api/client';
import i18n from '@/lib/i18n';

/** Token this device registered for the signed-in user (removed again on sign-out). */
let registeredToken: string | null = null;

/** EAS project id from the Expo config or the environment; null when not configured. */
export function easProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const fromConfig = typeof extra?.eas?.projectId === 'string' ? extra.eas.projectId.trim() : '';
  return fromConfig || env.easProjectId || null;
}

/** True only on a native build running on a real device with an EAS project id. */
export function pushAvailable(): boolean {
  return Platform.OS !== 'web' && Device.isDevice === true && easProjectId() !== null;
}

export function registeredPushToken(): string | null {
  return registeredToken;
}

/**
 * Asks for permission, gets the Expo push token and registers it with the API
 * (POST /account/push-tokens). Returns the token, or null when push is not
 * available, permission was refused or anything failed (never throws).
 */
export async function registerPushToken(): Promise<string | null> {
  const projectId = easProjectId();
  if (!pushAvailable() || !projectId) return null;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') {
      // Android 13+ only shows the permission prompt once a channel exists.
      await Notifications.setNotificationChannelAsync('default', {
        name: i18n.t('notifications.androidChannel'),
        importance: AndroidImportance.DEFAULT,
      });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return null;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await apiRequest<{ registered: boolean }>('/account/push-tokens', {
      method: 'POST',
      body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android', device_name: Device.deviceName ?? Device.modelName ?? null },
    });
    registeredToken = token;
    return token;
  } catch {
    return null;
  }
}

/** Removes this device's token from the account (DELETE /account/push-tokens) before signing out. */
export async function unregisterPushToken(): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  try {
    await apiRequest<{ registered: boolean }>('/account/push-tokens', { method: 'DELETE', body: { token } });
  } catch {
    // Offline or already signed out: the server drops tokens that stop working.
  }
}

/** Phase 19 security notices for the person themselves (`link.type` is `account_security`). */
const SECURITY_KINDS = ['security_new_sign_in', 'security_failed_attempts'];

/**
 * Screen a tapped notification opens. Hearing messages send `data.hearing` / `data.case`;
 * Phase 13 messages send `data.referral`, `data.advocate` (a connection), `data.fee` or `data.payment`;
 * Phase 14 sends `{type:'chat', conversation}`, `{type:'post', post}` and `{type:'group'|'group_invitation', group}`.
 */
export function notificationHref(data: Record<string, unknown> | null | undefined, role: 'advocate' | 'client'): Href | null {
  const id = (key: string): string | null => {
    const value = data?.[key];
    return typeof value === 'string' && value ? value : null;
  };
  const type = id('type');
  // Phase 19 (D4): a new sign-in or failed sign-in attempts open the account screen with its devices and "sign out everywhere".
  // `security_alert` (console alerts for admins) leads to the web Super Admin console only.
  if (type === 'security_alert') return null;
  if (type === 'account_security' || SECURITY_KINDS.includes(id('kind') ?? '')) return accountRoutes(role).home;
  // Phase 16 (account_updates): announcements, support tickets, feedback, verification, deletion requests and appeals.
  // `admin_support_ticket` and `legal_library` lead to the web Super Admin console only: nothing to open in the app.
  if (type === 'admin_support_ticket' || type === 'legal_library') return null;
  if (type === 'announcement') return announcementRoutes(role).home;
  if (type === 'support_ticket') return id('ticket') ? supportRoutes(role).ticket(id('ticket') as string) : supportRoutes(role).home;
  if (type === 'feedback') return id('feedback') ? feedbackRoutes(role).item(id('feedback') as string) : feedbackRoutes(role).home;
  if (type === 'verification') return role === 'advocate' ? verificationRoutes.home : null;
  if (type === 'deletion_request') return accountRoutes(role).deletion;
  if (type === 'appeal') return appealRoutes(role).home;
  // Phase 15 (search links): notes, the legal library, clients, tasks and documents.
  if (type === 'note' && id('case')) return role === 'advocate' ? (`${practiceRoutes.case(id('case') as string) as string}?tab=notes` as Href) : practiceRoutes.myCase(id('case') as string);
  if (type === 'library' && id('source')) return role === 'advocate' ? aiRoutes.library(id('source') as string, id('section')) : null;
  if (type === 'client' && id('client')) return role === 'advocate' ? practiceRoutes.client(id('client') as string) : null;
  if (type === 'task' && id('task')) return role === 'advocate' ? taskRoutes.task(id('task') as string) : null;
  if (type === 'document' && id('document')) return role === 'advocate' ? documentRoutes.document(id('document') as string) : documentRoutes.myDocument(id('document') as string);
  const conversation = id('conversation');
  if (type === 'chat' && conversation) return chatRoutes(role).conversation(conversation);
  const post = id('post');
  if (role === 'advocate' && type === 'post' && post) return communityRoutes.post(post);
  const group = id('group');
  if (role === 'advocate' && type === 'group_invitation') return chatRoutes(role).groupInvitations;
  if (role === 'advocate' && type === 'group' && group) return chatRoutes(role).group(group);
  const hearing = id('hearing');
  const caseUuid = id('case');
  const fee = id('fee');
  const payment = id('payment');
  if (role === 'advocate') {
    const referral = id('referral');
    const advocate = id('advocate');
    if (referral) return networkRoutes.referral(referral);
    if (advocate) return networkRoutes.advocate(advocate);
    if (payment) return financeRoutes.payment(payment);
    if (fee) return financeRoutes.fee(fee);
    if (hearing) return hearingRoutes.hearing(hearing);
    return caseUuid ? practiceRoutes.case(caseUuid) : null;
  }
  // A client has no payment screen of their own: the receipt is on the invoice, or in the Fees tab.
  if (fee) return financeRoutes.myFee(fee);
  if (payment) return financeRoutes.myFees;
  return caseUuid ? practiceRoutes.myCase(caseUuid) : null;
}
