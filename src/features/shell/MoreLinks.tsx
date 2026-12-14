/**
 * Shortcuts at the top of the More tab (Phase 14): the screens that are no longer bottom tabs
 * (Hearings, Documents), the community and groups, chat settings, notifications, appearance and
 * (Phase 15) search, the app lock and help & support.
 */
import { Bell, CalendarClock, CircleHelp, FileText, Fingerprint, MessageSquareMore, Newspaper, Palette, Search, UsersRound, type LucideIcon } from 'lucide-react-native';
import type { Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Card } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { featureFlags } from '@/features/auth/featureAccess';
import { chatRoutes } from '@/features/chat/routes';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { LinkRow } from '@/features/practice/components';
import { searchRoutes } from '@/features/search/routes';
import { usePublicConfig } from '@/features/system/queries';
import { tokens } from '@/theme/tokens';

import { shellRoutes, type AppRole } from './routes';
import { themedStyles } from '@/theme/themedStyles';

interface MoreLink {
  key: string;
  label: string;
  icon: LucideIcon;
  href: Href;
}

export function moreLinks(role: AppRole, features: Record<string, boolean> | undefined, t: (key: string) => string): MoreLink[] {
  const shell = shellRoutes(role);
  const chat = chatRoutes(role);
  const messaging = features?.messaging !== false;
  const community = features?.community !== false;
  const links: (MoreLink | false)[] =
    role === 'advocate'
      ? [
          { key: 'hearings', label: t('nav.hearings'), icon: CalendarClock, href: hearingRoutes.home() },
          { key: 'documents', label: t('nav.documents'), icon: FileText, href: documentRoutes.documents },
          messaging && community && { key: 'community', label: t('nav.community'), icon: Newspaper, href: chat.home('community') },
          messaging && { key: 'groups', label: t('shell.more.groups'), icon: UsersRound, href: chat.home('groups') },
          messaging && { key: 'chat-settings', label: t('chat.settings.title'), icon: MessageSquareMore, href: chat.settings },
          { key: 'notifications', label: t('shell.notifications.title'), icon: Bell, href: shell.notifications },
          { key: 'display', label: t('shell.display.title'), icon: Palette, href: shell.display },
          // Phase 15: search, the app lock and help & support.
          { key: 'search', label: t('search.title'), icon: Search, href: searchRoutes.home },
          { key: 'security', label: t('security.title'), icon: Fingerprint, href: shell.security },
          { key: 'help', label: t('help.title'), icon: CircleHelp, href: shell.help },
        ]
      : [
          { key: 'documents', label: t('nav.documents'), icon: FileText, href: documentRoutes.myDocuments },
          messaging && { key: 'chat-settings', label: t('chat.settings.title'), icon: MessageSquareMore, href: chat.settings },
          { key: 'notifications', label: t('shell.notifications.title'), icon: Bell, href: shell.notifications },
          { key: 'display', label: t('shell.display.title'), icon: Palette, href: shell.display },
          { key: 'search', label: t('search.title'), icon: Search, href: searchRoutes.home },
          { key: 'security', label: t('security.title'), icon: Fingerprint, href: shell.security },
          { key: 'help', label: t('help.title'), icon: CircleHelp, href: shell.help },
        ];
  return links.filter((link): link is MoreLink => link !== false);
}

export function MoreLinks({ role }: { role: AppRole }) {
  const { t } = useTranslation();
  const config = usePublicConfig();
  const { user } = useAuth();
  // Phase 16: a feature switched off for this person (auth/me `features`) hides its links like a platform switch does.
  const links = moreLinks(role, { ...config.data?.features, ...featureFlags(user) }, t);
  return (
    <Card padding="none" style={styles.card} testID="more-links">
      {links.map((link, index) => (
        <LinkRow key={link.key} href={link.href} first={index === 0} label={link.label} testID={`more-${link.key}`}>
          <View style={styles.row}>
            <link.icon size={20} color={tokens.color.primary} />
            <Text weight="medium">{link.label}</Text>
          </View>
        </LinkRow>
      ))}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  card: { paddingVertical: tokens.space.xs, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
}));
