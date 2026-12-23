import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/context';
import { useChatUnread } from '@/features/chat/queries';
import { useChatSession } from '@/features/chat/realtime';
import { badgeText, BrandTitle, HeaderActions, MenuButton } from '@/features/shell/HeaderButtons';
import { FloatingActions } from '@/features/shell/FloatingActions';
import { IntroHost } from '@/features/onboarding/IntroSlides';
import { ProfileDrawerProvider } from '@/features/shell/ProfileDrawer';
import { usePublicConfig } from '@/features/system/queries';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import { useDeviceLayout } from './deviceLayout';
import { visibleTabs, type RoleNavigation } from './roleNavigation';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/**
 * Guarded, adaptive tab navigator for one role.
 *
 * - Signed out or wrong role → redirected to the welcome screen.
 * - Portrait phone → white bottom tab bar, active item in primary.
 * - Tablet (any orientation) or landscape phone → dark sidebar rail with
 *   the active item highlighted in primary (matches the web portal sidebar).
 *
 * One navigator is used for both styles, so rotating the device keeps the
 * current screen and its state.
 *
 * Phase 14: hidden routes (Hearings, Documents) stay registered without a button (a hidden
 * trigger would send the navigator back to the first tab); the header has the profile drawer
 * (avatar, left) and the notification bell (right); the Chat tab shows the unread count; the
 * floating AI / screen action buttons sit above the bar; the real-time chat connection lives
 * here while the person is signed in.
 */
export function RoleTabs({ navigation }: { navigation: RoleNavigation }) {
  const { status, hasRole, user } = useAuth();
  const allowed = status === 'authenticated' && hasRole(navigation.role);

  if (status === 'loading') return null;
  if (!allowed || !user) {
    return <Redirect href="/welcome" />;
  }
  return (
    <ProfileDrawerProvider>
      <RoleTabsNavigator navigation={navigation} userUuid={user.uuid} />
    </ProfileDrawerProvider>
  );
}

function RoleTabsNavigator({ navigation, userUuid }: { navigation: RoleNavigation; userUuid: string }) {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const insets = useSafeAreaInsets();
  const config = usePublicConfig();
  // Chat is on unless the deployment switched messaging off.
  const messaging = config.data?.features?.messaging !== false;
  useChatSession({ uuid: userUuid }, messaging);
  const unread = useChatUnread(messaging).data?.messages ?? 0;

  const sidebar = layout.navigation === 'sidebar';
  const font = (weight: 'medium' | 'semibold') => fontFamilyFor(weight, i18n.language);
  // One point smaller on the bottom bar (the navigator's own 10 pt) once there are more than five tabs.
  const labelSize = tokens.fontSize.xs - (!sidebar && visibleTabs(navigation).length > 5 ? 2 : 1);

  return (
    <View style={styles.root}>
    <Tabs
      // Back from a screen of no tab (Notifications) returns to the tab it was opened from, not to the Dashboard.
      backBehavior="history"
      screenOptions={{
        tabBarPosition: sidebar ? 'left' : 'bottom',
        tabBarVariant: sidebar ? 'material' : 'uikit',
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: sidebar ? c.sidebarActiveForeground : c.primary,
        tabBarInactiveTintColor: sidebar ? c.sidebarForeground : c.muted,
        tabBarActiveBackgroundColor: sidebar ? c.sidebarActive : undefined,
        tabBarStyle: sidebar
          ? {
              backgroundColor: c.sidebar,
              borderRightColor: c.sidebarBorder,
              width: tokens.layout.sidebarCollapsedWidth,
              paddingTop: tokens.space.md,
              // The rail is narrow: replace the navigator's default 12-pt side
              // padding (it sets paddingStart/End) so labels such as
              // "Documents" or the Hindi labels are not cut off.
              paddingStart: tokens.space.xs,
              paddingEnd: tokens.space.xs,
            }
          : {
              backgroundColor: c.surface,
              borderTopColor: c.border,
              // The navigator's default 49-pt bar clipped the labels below the icons
              // (found in Phase 04 screenshots). 64 pt matches the website's bottom bar.
              height: tokens.space.xxl + tokens.space.md + insets.bottom,
              paddingTop: tokens.space.xs,
            },
        tabBarItemStyle: sidebar
          ? {
              borderRadius: tokens.radius.control,
              marginVertical: tokens.space.xxs,
              paddingVertical: tokens.space.sm,
            }
          : undefined,
        tabBarLabelStyle: { fontFamily: font('medium'), fontSize: labelSize },
        // Six advocate tabs share a phone's width, and the navigator pads each tab button by
        // 5 pt (not adjustable through tabBarItemStyle, which styles the outer wrapper). That cut
        // "Dashboard" and "Documents" short (Phase 06 screenshots), so on the bottom bar the label
        // may use 4 pt of that padding on each side: about 58 pt per label on a 360-pt phone.
        tabBarLabel: sidebar
          ? undefined
          : ({ color, children }) => (
              // The wrapper stretches across the button and reaches into its padding; the
              // one-line text is capped at its parent's width, so the wrapper must be wider.
              <View style={{ alignSelf: 'stretch', marginHorizontal: -tokens.space.xs }}>
                <Text numberOfLines={1} style={{ fontFamily: font('medium'), fontSize: labelSize, color, textAlign: 'center' }}>
                  {children}
                </Text>
              </View>
            ),
        headerTitleAlign: 'left',
        // Phase 15 (D9): menu (drawer) on the left, brand + title, then the screen's action, search and the bell.
        // Only the Dashboard (the one tab without its own stack) shows this header, so the menu button is Dashboard-only.
        headerLeft: () => <MenuButton />,
        headerTitle: ({ children }) => <BrandTitle title={children} />,
        headerRight: () => <HeaderActions />,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: c.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
        headerTitleStyle: { fontFamily: font('semibold'), fontSize: tokens.fontSize.lg, color: c.foreground },
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      {navigation.tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: t(tab.labelKey),
              headerShown: !tab.stack,
              // Tapping the active tab returns its stack to the list.
              popToTopOnBlur: tab.stack,
              tabBarIcon: ({ color, size }) => <Icon color={color} size={Math.min(size, 22)} />,
              tabBarBadge: tab.name === 'chat' && unread > 0 ? badgeText(unread) : undefined,
              tabBarBadgeStyle: { backgroundColor: c.danger, color: c.primaryForeground, fontFamily: font('semibold') },
              tabBarAccessibilityLabel: tab.name === 'chat' && unread > 0 ? t('chat.tabUnread', { count: unread }) : undefined,
              // No button for hidden routes; the route itself stays reachable.
              ...(tab.hidden ? { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } } : {}),
            }}
          />
        );
      })}
    </Tabs>
    <FloatingActions role={navigation.role === 'advocate' ? 'advocate' : 'client'} />
    {/* Phase 15 (D6): the first-run introduction, once per person (replayed from Help & support). */}
    <IntroHost role={navigation.role === 'advocate' ? 'advocate' : 'client'} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  root: { flex: 1 },
}));
