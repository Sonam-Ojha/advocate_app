/**
 * Header of the role areas (Phase 15, D9): the menu button (left, opens the drawer), the brand
 * name from the configuration, and on the right the screen's own action, search and the
 * notification bell.
 */
import { router } from 'expo-router';
import { Bell, Menu, Search } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { useAuth } from '@/features/auth/context';
import { useBranding } from '@/features/branding/context';
import { searchRoutes } from '@/features/search/routes';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { useHeaderActionValue } from './headerAction';
import { useNotificationInbox } from './notifications';
import { useProfileDrawer } from './ProfileDrawer';
import { roleOf, shellRoutes } from './routes';

/** Hamburger menu button: opens the profile drawer. */
export function MenuButton() {
  const { t } = useTranslation();
  const drawer = useProfileDrawer();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('shell.drawer.open')}
      onPress={drawer.open}
      hitSlop={6}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID="open-profile-drawer"
    >
      <Menu size={tokens.iconSize.lg} color={tokens.color.foreground} />
    </Pressable>
  );
}

/** @deprecated Phase 14 name of the menu button. */
export const ProfileButton = MenuButton;

/** The brand (from configuration) above the screen title. */
export function BrandTitle({ title }: { title?: string }) {
  const { appName } = useBranding();
  return (
    <View style={styles.title} testID="header-brand">
      <Text variant="caption" weight="semibold" tone="primary" numberOfLines={1} testID="header-brand-name">
        {appName}
      </Text>
      {title ? (
        <Text variant="heading" numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

/** "99+" for large counts. */
export function badgeText(count: number): string {
  return count > 99 ? '99+' : String(count);
}

export function SearchButton() {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('search.open')}
      onPress={() => router.push(searchRoutes.home)}
      hitSlop={6}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID="header-search"
    >
      <Search size={tokens.iconSize.md + 2} color={tokens.color.foreground} />
    </Pressable>
  );
}

export function NotificationBell() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const role = roleOf(user);
  const inbox = useNotificationInbox(role !== null);
  const unread = inbox.data?.unread ?? 0;
  if (!role) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? t('shell.notifications.bellUnread', { count: unread }) : t('shell.notifications.bell')}
      onPress={() => router.push(shellRoutes(role).notifications)}
      hitSlop={6}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID="notification-bell"
    >
      <Bell size={tokens.iconSize.md + 2} color={tokens.color.foreground} />
      {unread > 0 ? (
        <View style={styles.badge} testID="notification-bell-count">
          <Text variant="caption" weight="semibold" tone="inverse" style={styles.badgeText}>
            {badgeText(unread)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** The focused screen's action (if any), search and the bell. */
export function HeaderActions() {
  const action = useHeaderActionValue();
  return (
    <View style={styles.actions}>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          accessibilityState={{ selected: Boolean(action.active) }}
          onPress={action.onPress}
          hitSlop={6}
          style={({ pressed }) => [styles.button, (pressed || action.active) && styles.pressed]}
          testID={`header-action-${action.key}`}
        >
          <action.icon size={tokens.iconSize.md + 2} color={action.active ? tokens.color.primary : tokens.color.foreground} />
        </Pressable>
      ) : null}
      <SearchButton />
      <NotificationBell />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    button: {
      minWidth: tokens.layout.touchTarget,
      minHeight: tokens.layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: tokens.radius.pill,
    },
    pressed: { backgroundColor: tokens.color.primarySoft },
    actions: { flexDirection: 'row', alignItems: 'center', marginRight: tokens.space.xs },
    title: { minWidth: 0, maxWidth: 220 },
    badge: {
      position: 'absolute',
      top: tokens.space.xs,
      right: tokens.space.xxs,
      minWidth: tokens.space.md + 2,
      paddingHorizontal: tokens.space.xs,
      borderRadius: tokens.radius.pill,
      backgroundColor: tokens.color.danger,
      alignItems: 'center',
    },
    badgeText: { fontSize: tokens.fontSize.xs - 2, lineHeight: tokens.lineHeight.xs - 2 },
  }),
);
