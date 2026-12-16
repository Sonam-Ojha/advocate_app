/**
 * The More tab as a grouped settings menu (owner request 2026-12-16; the profile is in the side menu): every screen sorted into
 * categories (account, practice, messages and alerts, app settings, help and support, privacy). Forms that used to sit
 * on this screen (profile, password and devices, notification settings) have their own screens. Routes only from the
 * features' route helpers; a feature switched off for the platform or the person hides its row.
 */
import type { Href } from 'expo-router';
import {
  BellRing,
  Building2,
  CalendarClock,
  CircleHelp,
  CreditCard,
  FileText,
  Fingerprint,
  IndianRupee,
  KeyRound,
  LifeBuoy,
  MailPlus,
  Megaphone,
  MessageSquareMore,
  Newspaper,
  Palette,
  Scale,
  ShieldCheck,
  UsersRound,
  UserX,
  Vote,
  type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Card } from '@/components/ui';
import { accountRoutes } from '@/features/account/routes';
import { announcementRoutes } from '@/features/announcements/routes';
import { appealRoutes } from '@/features/appeals/routes';
import { useAuth } from '@/features/auth/context';
import { featureFlags, featureState, type FeatureKey } from '@/features/auth/featureAccess';
import { FeatureNotice } from '@/features/account/FeatureNotice';
import type { AuthUser } from '@/features/auth/types';
import { AccessBadge } from '@/features/billing/components';
import { useSubscriptionAccess } from '@/features/billing/queries';
import { billingRoutes } from '@/features/billing/routes';
import { useMyChamberInvitations } from '@/features/chambers/queries';
import { chamberRoutes } from '@/features/chambers/routes';
import { chatRoutes } from '@/features/chat/routes';
import { clientInvitationRoutes } from '@/features/clientInvitation/routes';
import { documentRoutes } from '@/features/documents/routes';
import { featureBoardRoutes } from '@/features/featureBoard/routes';
import { financeRoutes } from '@/features/finance/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { networkRoutes } from '@/features/network/routes';
import { LinkRow } from '@/features/practice/components';
import { supportRoutes } from '@/features/support/routes';
import { usePublicConfig } from '@/features/system/queries';
import { verificationRoutes } from '@/features/verification/routes';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { shellRoutes, type AppRole } from './routes';

export interface MoreItem {
  key: string;
  label: string;
  icon: LucideIcon;
  href: Href;
  testID: string;
}

export interface MoreSection {
  key: 'account' | 'practice' | 'communication' | 'app' | 'help' | 'privacy';
  title: string;
  items: MoreItem[];
}

/** Advocates may use the Legal AI assistant (Phase 09). */

/**
 * The menu for a role. `features` is the platform switches merged with the person's own (`false` hides a row);
 * `permissions` gates the Legal AI assistant.
 */
export function moreSections(role: AppRole, features: Record<string, boolean> | undefined, t: (key: string) => string, permissions: string[] = []): MoreSection[] {
  const shell = shellRoutes(role);
  const chat = chatRoutes(role);
  const account = accountRoutes(role);
  const on = (key: string) => features?.[key] !== false;
  const messaging = on('messaging');
  const advocate = role === 'advocate';

  const item = (key: string, label: string, icon: LucideIcon, href: Href, testID = `more-${key}`): MoreItem => ({ key, label, icon, href, testID });
  const sections: { key: MoreSection['key']; title: string; items: (MoreItem | false)[] }[] = [
    {
      key: 'account',
      title: t('shell.more.sections.account'),
      items: [
        advocate && item('verification', t('verification.title'), ShieldCheck, verificationRoutes.home, 'account-link-verification'),
        !advocate && item('invitation', t('clientInvitation.title'), MailPlus, clientInvitationRoutes.accept(), 'account-link-invitation'),
        item('sign-in', t('shell.more.items.signIn'), KeyRound, account.devices),
        item('security', t('security.title'), Fingerprint, shell.security),
      ],
    },
    {
      key: 'practice',
      title: advocate ? t('shell.more.sections.practice') : t('shell.more.sections.cases'),
      items: advocate
        ? [
            item('hearings', t('nav.hearings'), CalendarClock, hearingRoutes.home()),
            item('documents', t('nav.documents'), FileText, documentRoutes.documents),
            item('chambers', t('chambers.settings.title'), Building2, chamberRoutes.home),
            item('finance', t('finance.settings.accountTitle'), IndianRupee, financeRoutes.home),
            item('subscription', t('billing.settings.title'), CreditCard, billingRoutes.home),
            on('network') && item('network', t('network.settings.title'), UsersRound, networkRoutes.home),
          ]
        : [item('documents', t('nav.documents'), FileText, documentRoutes.myDocuments)],
    },
    {
      key: 'communication',
      title: t('shell.more.sections.communication'),
      items: [
        advocate && messaging && on('community') && item('community', t('nav.community'), Newspaper, chat.home('community')),
        advocate && messaging && item('groups', t('shell.more.groups'), UsersRound, chat.home('groups')),
        messaging && item('chat-settings', t('chat.settings.title'), MessageSquareMore, chat.settings),
        item('notification-settings', t('shell.more.items.notificationSettings'), BellRing, account.notificationSettings),
      ],
    },
    {
      key: 'app',
      title: t('shell.more.sections.app'),
      items: [item('display', t('shell.display.title'), Palette, shell.display)],
    },
    {
      key: 'help',
      title: t('shell.more.sections.help'),
      items: [
        item('help', t('help.title'), CircleHelp, shell.help),
        item('support', t('support.title'), LifeBuoy, supportRoutes(role).home, 'account-link-support'),
        item('feature-board', t('featureBoard.title'), Vote, featureBoardRoutes(role).home, 'account-link-feature-board'),
        item('announcements', t('announcements.title'), Megaphone, announcementRoutes(role).home, 'account-link-announcements'),
      ],
    },
    {
      key: 'privacy',
      title: t('shell.more.sections.privacy'),
      items: [
        item('appeals', t('appeals.title'), Scale, appealRoutes(role).home, 'account-link-appeals'),
        item('delete-account', t('accountDeletion.title'), UserX, account.deletion, 'account-link-delete-account'),
      ],
    },
  ];
  return sections
    .map((section) => ({ key: section.key, title: section.title, items: section.items.filter((entry): entry is MoreItem => entry !== false) }))
    .filter((section) => section.items.length > 0);
}

/** Every row of the menu in order (all categories). */
export function moreItems(role: AppRole, features: Record<string, boolean> | undefined, t: (key: string) => string, permissions: string[] = []): MoreItem[] {
  return moreSections(role, features, t, permissions).flatMap((section) => section.items);
}

/** Small status on a row: pending chamber invitations, the subscription state. */
function RowBadge({ itemKey }: { itemKey: string }) {
  const { t } = useTranslation();
  const invitations = useMyChamberInvitations();
  const { access } = useSubscriptionAccess();
  if (itemKey === 'chambers') {
    const pending = invitations.data?.items.length ?? 0;
    return pending > 0 ? <Badge tone="warning" label={t('chambers.settings.pending', { count: pending })} testID="pending-chamber-invitations" /> : null;
  }
  if (itemKey === 'subscription' && access) return <AccessBadge access={access} />;
  return null;
}

export function MoreMenu({ role, user, footer }: { role: AppRole; user: AuthUser; footer?: ReactNode }) {
  const { t } = useTranslation();
  const config = usePublicConfig();
  const { user: current } = useAuth();
  // Phase 16: a feature switched off for this person (auth/me `features`) hides its row like a platform switch does.
  const sections = moreSections(role, { ...config.data?.features, ...featureFlags(current) }, t, user.permissions);
  const status = user.advocate_profile?.verification_status;
  // A feature locked for this advocate (verification, restriction) stays listed with the reason instead of a link.
  const locked: { key: FeatureKey; testID: string; label: string; icon: LucideIcon }[] =
    role === 'advocate'
      ? [
          { key: 'network' as const, testID: 'network', label: t('network.settings.title'), icon: UsersRound, show: true },
        ].filter((entry) => entry.show && config.data?.features?.[entry.key] !== false && !featureState(current, entry.key).enabled)
      : [];

  return (
    <View style={styles.menu} testID="more-menu">
      {sections.map((section) => (
        <View key={section.key} style={styles.section} testID={`more-section-${section.key}`}>
          <Text variant="label" weight="semibold" style={styles.heading} accessibilityRole="header">
            {section.title}
          </Text>
          <Card padding="none" style={styles.card}>
            {section.items.map((entry, index) => (
              <LinkRow key={entry.key} href={entry.href} first={index === 0} label={entry.label} testID={entry.testID}>
                <View style={styles.row}>
                  <View style={styles.icon}>
                    <entry.icon size={18} color={tokens.color.primary} />
                  </View>
                  <Text weight="medium" style={styles.label}>
                    {entry.label}
                  </Text>
                  {role === 'advocate' && (entry.key === 'chambers' || entry.key === 'subscription') ? <RowBadge itemKey={entry.key} /> : null}
                  {role === 'advocate' && entry.key === 'verification' && status ? (
                    <Badge label={t(`account.verificationStatus.${status}`)} tone={status === 'verified' ? 'success' : status === 'pending' ? 'warning' : 'neutral'} testID="verification-status" />
                  ) : null}
                </View>
              </LinkRow>
            ))}
            {section.key === 'practice'
              ? locked.map((entry) => (
                  <View key={entry.key} style={[styles.lockedRow, styles.divider]} testID={`${entry.testID}-section`}>
                    <View style={styles.row}>
                      <View style={styles.icon}>
                        <entry.icon size={18} color={tokens.color.muted} />
                      </View>
                      <Text weight="medium" style={styles.label}>
                        {entry.label}
                      </Text>
                    </View>
                    <FeatureNotice reason={featureState(current, entry.key).reason} advocate feature={entry.key} testID={`${entry.testID}-unavailable`} />
                  </View>
                ))
              : null}
          </Card>
        </View>
      ))}
      {footer}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    menu: { gap: tokens.space.lg },
    section: { gap: tokens.space.xs },
    heading: { paddingHorizontal: tokens.space.xs, color: tokens.color.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
    card: { paddingVertical: tokens.space.xxs, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, flex: 1 },
    icon: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.color.primarySoft,
    },
    label: { flex: 1 },
    lockedRow: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm + 2, gap: tokens.space.sm },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  }),
);
