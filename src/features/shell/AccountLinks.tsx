/**
 * "Help and account" rows of the More tab (Phase 16): announcements, support tickets, feedback, the advocate's verification,
 * moderation appeals and the account deletion request; Phase 17 adds "Invite and earn" (the platform referral program), Phase 18
 * the feature board and, for clients, "Accept an invitation".
 * Routes only from the features' route helpers.
 */
import type { Href } from 'expo-router';
import { Gift, Lightbulb, LifeBuoy, MailPlus, Megaphone, Scale, ShieldCheck, UserX, Vote, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { accountRoutes } from '@/features/account/routes';
import { announcementRoutes } from '@/features/announcements/routes';
import { appealRoutes } from '@/features/appeals/routes';
import { clientInvitationRoutes } from '@/features/clientInvitation/routes';
import { featureBoardRoutes } from '@/features/featureBoard/routes';
import { feedbackRoutes } from '@/features/feedback/routes';
import { referralRoutes } from '@/features/invite/routes';
import { LinkRow } from '@/features/practice/components';
import { supportRoutes } from '@/features/support/routes';
import { verificationRoutes } from '@/features/verification/routes';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import type { AppRole } from './routes';

interface AccountLink {
  key: string;
  label: string;
  icon: LucideIcon;
  href: Href;
}

export function accountLinks(role: AppRole, t: (key: string) => string): AccountLink[] {
  const links: (AccountLink | false)[] = [
    { key: 'announcements', label: t('announcements.title'), icon: Megaphone, href: announcementRoutes(role).home },
    { key: 'support', label: t('support.title'), icon: LifeBuoy, href: supportRoutes(role).home },
    { key: 'feedback', label: t('feedback.title'), icon: Lightbulb, href: feedbackRoutes(role).home },
    // Phase 18: the feature board (coming soon, voting).
    { key: 'feature-board', label: t('featureBoard.title'), icon: Vote, href: featureBoardRoutes(role).home },
    { key: 'invite', label: t('invite.title'), icon: Gift, href: referralRoutes(role).home },
    role === 'client' && { key: 'invitation', label: t('clientInvitation.title'), icon: MailPlus, href: clientInvitationRoutes.accept() },
    role === 'advocate' && { key: 'verification', label: t('verification.title'), icon: ShieldCheck, href: verificationRoutes.home },
    { key: 'appeals', label: t('appeals.title'), icon: Scale, href: appealRoutes(role).home },
    { key: 'delete-account', label: t('accountDeletion.title'), icon: UserX, href: accountRoutes(role).deletion },
  ];
  return links.filter((link): link is AccountLink => link !== false);
}

export function AccountLinks({ role }: { role: AppRole }) {
  const { t } = useTranslation();
  return (
    <Card padding="none" style={styles.card} testID="account-links">
      <Text variant="label" weight="semibold" style={styles.heading} accessibilityRole="header">
        {t('shell.more.helpAndAccount')}
      </Text>
      {accountLinks(role, t).map((link, index) => (
        <LinkRow key={link.key} href={link.href} first={index === 0} label={link.label} testID={`account-link-${link.key}`}>
          <View style={styles.row}>
            <link.icon size={20} color={tokens.color.primary} />
            <Text weight="medium">{link.label}</Text>
          </View>
        </LinkRow>
      ))}
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { paddingVertical: tokens.space.xs, overflow: 'hidden' },
    heading: { paddingHorizontal: tokens.space.md, paddingTop: tokens.space.sm, paddingBottom: tokens.space.xs },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  }),
);
