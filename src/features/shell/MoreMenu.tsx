/**
 * The More tab as a grouped settings menu (owner request 2026-12-16; the profile is in the side menu): every screen sorted into
 * categories (your work, account and billing, settings, help and privacy; 2026-12-22). Forms that used to sit
 * on this screen (profile, password and devices, notification settings) have their own screens. Routes only from the
 * features' route helpers; a feature switched off for the platform or the person hides its row.
 */
import type { Href } from 'expo-router';
import {
  BellRing,
  Building2,
  CalendarClock,
  CreditCard,
  FileText,
  Fingerprint,
  KeyRound,
  LifeBuoy,
  MailPlus,
  Palette,
  ShieldCheck,
  UserX,
  type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Card, type Tone } from '@/components/ui';
import { softTone } from '@/components/ui/tones';
import { accountRoutes } from '@/features/account/routes';
import { useAuth } from '@/features/auth/context';
import { featureFlags } from '@/features/auth/featureAccess';
import type { AuthUser } from '@/features/auth/types';
import { AccessBadge } from '@/features/billing/components';
import { useSubscriptionAccess } from '@/features/billing/queries';
import { billingRoutes } from '@/features/billing/routes';
import { useMyChamberInvitations } from '@/features/chambers/queries';
import { chamberRoutes } from '@/features/chambers/routes';
import { clientInvitationRoutes } from '@/features/clientInvitation/routes';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes } from '@/features/hearings/routes';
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
  key: 'work' | 'account' | 'settings' | 'help';
  title: string;
  /** Colour of the section's row icons, so each group is easy to tell apart. */
  tone: Tone;
  items: MoreItem[];
}

/**
 * The menu for a role (regrouped 2026-12-22: daily work first, no one-row sections). `_features` (the platform switches
 * merged with the person's own) and `permissions` are kept for callers: no row depends on them now.
 */
export function moreSections(role: AppRole, _features: Record<string, boolean> | undefined, t: (key: string) => string, _permissions: string[] = []): MoreSection[] {
  const shell = shellRoutes(role);
  const account = accountRoutes(role);
  const advocate = role === 'advocate';

  const item = (key: string, label: string, icon: LucideIcon, href: Href, testID = `more-${key}`): MoreItem => ({ key, label, icon, href, testID });
  const sections: { key: MoreSection['key']; title: string; tone: Tone; items: (MoreItem | false)[] }[] = [
    {
      // What the person opens every day.
      key: 'work',
      title: advocate ? t('shell.more.sections.work') : t('shell.more.sections.cases'),
      tone: 'primary',
      items: advocate
        ? [
            item('hearings', t('nav.hearings'), CalendarClock, hearingRoutes.home()),
            item('documents', t('nav.documents'), FileText, documentRoutes.documents),
            item('chambers', t('chambers.settings.title'), Building2, chamberRoutes.home),
          ]
        : [item('documents', t('nav.documents'), FileText, documentRoutes.myDocuments)],
    },
    {
      // Who the person is, what they pay and how they sign in.
      key: 'account',
      title: advocate ? t('shell.more.sections.account') : t('shell.more.sections.clientAccount'),
      tone: 'accent',
      items: [
        advocate && item('verification', t('verification.title'), ShieldCheck, verificationRoutes.home, 'account-link-verification'),
        !advocate && item('invitation', t('clientInvitation.title'), MailPlus, clientInvitationRoutes.accept(), 'account-link-invitation'),
        advocate && item('subscription', t('billing.settings.title'), CreditCard, billingRoutes.home),
        item('sign-in', t('shell.more.items.signIn'), KeyRound, account.devices),
        item('security', t('security.title'), Fingerprint, shell.security),
      ],
    },
    {
      // How the app behaves for this person.
      key: 'settings',
      title: t('shell.more.sections.settings'),
      tone: 'warning',
      items: [
        item('notification-settings', t('shell.more.items.notificationSettings'), BellRing, account.notificationSettings),
        item('display', t('shell.display.title'), Palette, shell.display),
      ],
    },
    {
      // Getting help, and leaving (last, so it is never pressed by accident).
      key: 'help',
      title: t('shell.more.sections.help'),
      tone: 'neutral',
      items: [
        item('support', t('support.title'), LifeBuoy, supportRoutes(role).home, 'account-link-support'),
        item('delete-account', t('accountDeletion.title'), UserX, account.deletion, 'account-link-delete-account'),
      ],
    },
  ];
  return sections
    .map((section) => ({ ...section, items: section.items.filter((entry): entry is MoreItem => entry !== false) }))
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
                  <View style={[styles.icon, { backgroundColor: softTone[iconTone(section.tone, entry.key)].background }]}>
                    <entry.icon size={18} color={softTone[iconTone(section.tone, entry.key)].foreground} />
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
          </Card>
        </View>
      ))}
      {footer}
    </View>
  );
}

/** A row's icon colour: its section's, except Delete account, which is red. */
function iconTone(sectionTone: Tone, itemKey: string): Tone {
  return itemKey === 'delete-account' ? 'danger' : sectionTone;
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
