/**
 * Left profile drawer (Phase 14, D7; Phase 15, D9): opened from the menu button in the header. The
 * person's name, role and contact, the subscription summary (advocates), links for their role,
 * search, settings, help & support, theme, language, text size and sign-out. Advocates and clients only:
 * there is nothing for a Super Admin in the app.
 */
import { router, type Href } from 'expo-router';
import {
  Bell,
  Briefcase,
  ChevronRight,
  CircleHelp,
  Search,
  Settings,
  CalendarClock,
  CreditCard,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  Newspaper,
  Receipt,
  Sparkles,
  Type,
  Users,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Text } from '@/components/Text';
import { Avatar, Button } from '@/components/ui';
import { aiRoutes } from '@/features/ai/routes';
import { useAuth } from '@/features/auth/context';
import { billingRoutes } from '@/features/billing/routes';
import { chatRoutes } from '@/features/chat/routes';
import { documentRoutes } from '@/features/documents/routes';
import { financeRoutes } from '@/features/finance/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { networkRoutes } from '@/features/network/routes';
import { practiceRoutes } from '@/features/practice/routes';
import { ChoiceChips } from '@/features/practice/components';
import { useFontSizeChoice, useThemeChoice } from '@/features/preferences/appearance';
import { searchRoutes } from '@/features/search/routes';
import { FONT_SIZES, type FontSizeChoice } from '@/lib/fontScale';
import { THEME_PREFERENCES, type ThemePreference } from '@/theme/scheme';
import { tokens } from '@/theme/tokens';

import { roleOf, shellRoutes, type AppRole } from './routes';
import { themedStyles } from '@/theme/themedStyles';
import { useReducedMotion } from '@/lib/reducedMotion';

const c = tokens.color;
const AI_PERMISSION = 'ai.assistant.use';

const DrawerContext = createContext<{ open: () => void }>({ open: () => undefined });

export function useProfileDrawer() {
  return useContext(DrawerContext);
}

/** Holds the drawer for a role area; the header avatar opens it. */
export function ProfileDrawerProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  return (
    <DrawerContext.Provider value={{ open: () => setVisible(true) }}>
      {children}
      <ProfileDrawer visible={visible} onClose={() => setVisible(false)} />
    </DrawerContext.Provider>
  );
}

/**
 * Text size: Small, Default, Large, Extra Large (applied at once, remembered on this device and
 * saved to the account, Phase 15).
 */
export function FontSizeChooser({ testID = 'font-size' }: { testID?: string }) {
  const { t } = useTranslation();
  const [size, setSize] = useFontSizeChoice();
  return (
    <ChoiceChips<FontSizeChoice>
      label={t('shell.display.fontSize')}
      value={size}
      onChange={setSize}
      options={FONT_SIZES.map((value) => ({ value, label: t(`shell.display.sizes.${value}`) }))}
      testID={testID}
    />
  );
}

/** Theme: follow the system, light or dark (Phase 15, D1). */
export function ThemeChooser({ testID = 'theme-choice' }: { testID?: string }) {
  const { t } = useTranslation();
  const [preference, setPreference] = useThemeChoice();
  return (
    <ChoiceChips<ThemePreference>
      label={t('theme.label')}
      value={preference}
      onChange={setPreference}
      options={THEME_PREFERENCES.map((value) => ({ value, label: t(`theme.options.${value}`) }))}
      testID={testID}
    />
  );
}

interface DrawerLink {
  key: string;
  label: string;
  icon: LucideIcon;
  href: Href;
}

function linksFor(role: AppRole, canAi: boolean, t: (key: string) => string): DrawerLink[] {
  const shell = shellRoutes(role);
  const chat = chatRoutes(role);
  if (role === 'client') {
    return [
      { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, href: shell.home },
      { key: 'cases', label: t('nav.cases'), icon: Briefcase, href: practiceRoutes.myCases },
      { key: 'documents', label: t('nav.documents'), icon: FileText, href: documentRoutes.myDocuments },
      { key: 'fees', label: t('nav.fees'), icon: Receipt, href: financeRoutes.myFees },
      { key: 'chat', label: t('nav.chat'), icon: MessagesSquare, href: chat.home() },
      { key: 'notifications', label: t('shell.notifications.title'), icon: Bell, href: shell.notifications },
      { key: 'search', label: t('search.title'), icon: Search, href: searchRoutes.home },
      { key: 'settings', label: t('shell.drawer.settings'), icon: Settings, href: shell.more },
      { key: 'help', label: t('help.title'), icon: CircleHelp, href: shell.help },
    ];
  }
  return [
    { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, href: shell.home },
    { key: 'cases', label: t('nav.cases'), icon: Briefcase, href: practiceRoutes.cases },
    { key: 'clients', label: t('nav.clients'), icon: Users, href: practiceRoutes.clients },
    { key: 'hearings', label: t('nav.hearings'), icon: CalendarClock, href: hearingRoutes.home() },
    { key: 'documents', label: t('nav.documents'), icon: FileText, href: documentRoutes.documents },
    { key: 'chat', label: t('nav.chat'), icon: MessagesSquare, href: chat.home() },
    { key: 'community', label: t('nav.community'), icon: Newspaper, href: chat.home('community') },
    { key: 'network', label: t('network.settings.title'), icon: UsersRound, href: networkRoutes.home },
    { key: 'finance', label: t('finance.settings.accountTitle'), icon: IndianRupee, href: financeRoutes.home },
    { key: 'subscription', label: t('billing.settings.title'), icon: CreditCard, href: billingRoutes.home },
    ...(canAi ? [{ key: 'ai', label: t('ai.settings.title'), icon: Sparkles, href: aiRoutes.home }] : []),
    { key: 'notifications', label: t('shell.notifications.title'), icon: Bell, href: shell.notifications },
    { key: 'search', label: t('search.title'), icon: Search, href: searchRoutes.home },
    { key: 'settings', label: t('shell.drawer.settings'), icon: Settings, href: shell.more },
    { key: 'help', label: t('help.title'), icon: CircleHelp, href: shell.help },
  ];
}

/** Advocates: where the subscription stands (from `auth/me`), linking to the subscription screen. */
function SubscriptionSummary({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const access = user?.subscription;
  if (!access) return null;
  const status =
    access.status === 'complimentary' && access.complimentary
      ? t(`billing.status.complimentary_${access.complimentary.type}`)
      : t(`billing.status.${access.status}`, { defaultValue: access.status });
  const days = access.days_left;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('shell.drawer.subscription')}: ${status}${access.plan ? `, ${access.plan.name}` : ''}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.subscription, pressed && styles.linkPressed]}
      testID="drawer-subscription"
    >
      <CreditCard size={tokens.iconSize.md} color={c.primary} />
      <View style={styles.headText}>
        <Text variant="caption">{t('shell.drawer.subscription')}</Text>
        <Text weight="semibold" numberOfLines={1}>
          {access.plan ? `${status} · ${access.plan.name}` : status}
        </Text>
        {typeof days === 'number' && days >= 0 && (access.status === 'trial' || access.status === 'active' || access.status === 'grace') ? (
          <Text variant="small">{t('shell.drawer.daysLeft', { count: days })}</Text>
        ) : null}
        {access.mode === 'read_only' ? (
          <Text variant="small" tone="danger">
            {t('shell.drawer.readOnly')}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={tokens.iconSize.md} color={c.muted} />
    </Pressable>
  );
}

export function ProfileDrawer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const reducedMotion = useReducedMotion();
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [signingOut, setSigningOut] = useState(false);
  const role = roleOf(user);
  if (!user || !role) return null;
  const panelWidth = Math.min(340, Math.round(width * 0.86));
  const links = linksFor(role, user.permissions.includes(AI_PERMISSION), t);

  const go = (href: Href) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root} testID="profile-drawer">
        <View
          style={[styles.panel, { width: panelWidth, paddingTop: insets.top + tokens.space.md, paddingBottom: insets.bottom + tokens.space.md, paddingLeft: insets.left }]}
          accessibilityViewIsModal
        >
          <View style={styles.head}>
            <Avatar name={user.name} size={52} />
            <View style={styles.headText}>
              <Text variant="heading" numberOfLines={2} testID="drawer-name">
                {user.name}
              </Text>
              <Text variant="small" testID="drawer-role">
                {t(`roles.${role}`)}
              </Text>
              {user.email || user.phone ? (
                <Text variant="caption" numberOfLines={1} testID="drawer-contact">
                  {user.email ?? user.phone}
                </Text>
              ) : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shell.drawer.close')} onPress={onClose} hitSlop={8} style={styles.close} testID="close-profile-drawer">
              <X size={22} color={c.foreground} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {role === 'advocate' ? <SubscriptionSummary onOpen={() => go(billingRoutes.home)} /> : null}
            <View accessibilityRole="menu">
              {links.map((link) => {
                const Icon = link.icon;
                return (
                  <Pressable
                    key={link.key}
                    accessibilityRole="menuitem"
                    accessibilityLabel={link.label}
                    onPress={() => go(link.href)}
                    style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}
                    testID={`drawer-link-${link.key}`}
                  >
                    <Icon size={20} color={c.primary} />
                    <Text weight="medium" style={styles.linkText}>
                      {link.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.divider} />
            <Text variant="label" weight="semibold" accessibilityRole="header">
              {t('shell.drawer.appearance')}
            </Text>
            <ThemeChooser testID="drawer-theme" />
            <LanguageSwitcher />
            <View style={styles.sizeRow}>
              <Type size={16} color={c.muted} />
              <Text variant="caption">{t('shell.display.hint')}</Text>
            </View>
            <FontSizeChooser testID="drawer-font-size" />
            <View style={styles.divider} />
            <Button
              title={t('account.signOut')}
              variant="secondary"
              icon={LogOut}
              loading={signingOut}
              disabled={signingOut}
              onPress={() => {
                setSigningOut(true);
                void signOut().finally(() => {
                  setSigningOut(false);
                  onClose();
                });
              }}
              testID="drawer-sign-out"
            />
          </ScrollView>
        </View>
        <Pressable style={styles.backdrop} accessibilityRole="button" accessibilityLabel={t('shell.drawer.close')} onPress={onClose} testID="drawer-backdrop" />
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  backdrop: { flex: 1, backgroundColor: c.overlay },
  panel: { backgroundColor: c.surface, boxShadow: tokens.shadow.raised, borderTopRightRadius: tokens.radius.card, borderBottomRightRadius: tokens.radius.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.md },
  headText: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
  close: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: tokens.space.md, gap: tokens.space.md, paddingBottom: tokens.space.lg },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    minHeight: tokens.layout.touchTarget,
    paddingHorizontal: tokens.space.sm,
    borderRadius: tokens.radius.control,
  },
  linkPressed: { backgroundColor: c.primarySoft },
  linkText: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2 },
  subscription: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.primarySoft,
  },
}));
