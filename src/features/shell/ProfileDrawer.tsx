/**
 * Left profile drawer (Phase 14, D7; Phase 15, D9): opened from the menu button in the header. The
 * person's name, role and contact, the subscription card (advocates; it is also the way to the
 * subscription screen), links for their role that the tab bar does not already cover (owner request
 * 2026-12-16), a compact theme switch and sign-out. Settings and help are in More; language and text
 * size are in More → Display. Redesigned 2026-12-23. Advocates and clients only: there is nothing for
 * a Super Admin in the app.
 */
import { router, type Href } from 'expo-router';
import {
  ChevronRight,
  CalendarClock,
  CreditCard,
  FileText,
  LogOut,
  Monitor,
  Moon,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Avatar, Badge, IconTile, SegmentedControl, type Tone } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { accountRoutes } from '@/features/account/routes';
import { billingRoutes } from '@/features/billing/routes';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { ChoiceChips } from '@/features/practice/components';
import { useFontSizeChoice, useThemeChoice } from '@/features/preferences/appearance';
import { FONT_SIZES, type FontSizeChoice } from '@/lib/fontScale';
import { THEME_PREFERENCES, type ThemePreference } from '@/theme/scheme';
import { tokens } from '@/theme/tokens';
import { softTone } from '@/components/ui/tones';

import { roleOf, type AppRole } from './routes';
import { themedStyles } from '@/theme/themedStyles';
import { useReducedMotion } from '@/lib/reducedMotion';

const c = tokens.color;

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

const THEME_ICONS: Record<ThemePreference, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

/** Theme: follow the system, light or dark (Phase 15, D1): a compact switch with an icon each. */
export function ThemeChooser({ testID = 'theme-choice' }: { testID?: string }) {
  const { t } = useTranslation();
  const [preference, setPreference] = useThemeChoice();
  return (
    <View testID={testID}>
      <SegmentedControl<ThemePreference>
        label={t('theme.label')}
        value={preference}
        onChange={setPreference}
        options={THEME_PREFERENCES.map((value) => ({
          value,
          label: value === 'system' ? t('shell.drawer.themeSystem') : t(`theme.options.${value}`),
          icon: THEME_ICONS[value],
        }))}
      />
    </View>
  );
}

interface DrawerLink {
  key: string;
  label: string;
  icon: LucideIcon;
  tone: Tone;
  href: Href;
}

/** The subscription screen is reached from the subscription card, so it is not listed again. */
function linksFor(role: AppRole, t: (key: string) => string): DrawerLink[] {
  const profile: DrawerLink = { key: 'profile', label: t('account.profileTitle'), icon: UserRound, tone: 'primary', href: accountRoutes(role).profile };
  if (role === 'client') {
    return [
      profile,
      { key: 'documents', label: t('nav.documents'), icon: FileText, tone: 'accent', href: documentRoutes.myDocuments },
    ];
  }
  return [
    profile,
    { key: 'hearings', label: t('nav.hearings'), icon: CalendarClock, tone: 'warning', href: hearingRoutes.home() },
    { key: 'documents', label: t('nav.documents'), icon: FileText, tone: 'accent', href: documentRoutes.documents },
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
  const showDays = typeof days === 'number' && days >= 0 && (access.status === 'trial' || access.status === 'active' || access.status === 'grace');
  const readOnly = access.mode === 'read_only';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('shell.drawer.subscription')}: ${status}${access.plan ? `, ${access.plan.name}` : ''}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.subscription, pressed && styles.pressed]}
      testID="drawer-subscription"
    >
      <View style={styles.subscriptionIcon}>
        <CreditCard size={tokens.iconSize.md} color={c.primaryForeground} />
      </View>
      <View style={styles.grow}>
        <Text variant="caption">{t('shell.drawer.subscription')}</Text>
        <Text weight="semibold" numberOfLines={1}>
          {access.plan ? `${status} · ${access.plan.name}` : status}
        </Text>
        {readOnly ? (
          <Text variant="caption" tone="danger" numberOfLines={2}>
            {t('shell.drawer.readOnly')}
          </Text>
        ) : null}
      </View>
      {showDays ? <Badge label={t('shell.drawer.daysLeft', { count: days })} tone={days <= 3 ? 'warning' : 'primary'} /> : null}
      <ChevronRight size={18} color={c.muted} />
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
  const panelWidth = Math.min(320, Math.round(width * 0.84));
  const links = linksFor(role, t);
  const contact = user.email ?? user.phone;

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
            <Avatar name={user.name} size={80} />
            <Text variant="heading" weight="bold" numberOfLines={1} testID="drawer-name" style={styles.name}>
              {user.name}
            </Text>
            {contact ? (
              <Text variant="caption" numberOfLines={1} testID="drawer-contact" style={styles.centerText}>
                {contact}
              </Text>
            ) : null}
            <Badge label={t(`roles.${role}`)} tone="primary" testID="drawer-role" style={styles.roleBadge} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('shell.drawer.close')} onPress={onClose} hitSlop={8} style={({ pressed }) => [styles.close, pressed && styles.pressed]} testID="close-profile-drawer">
              <X size={20} color={c.muted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {role === 'advocate' ? <SubscriptionSummary onOpen={() => go(billingRoutes.home)} /> : null}
            <View accessibilityRole="menu" style={styles.links}>
              {links.map((link) => (
                <Pressable
                  key={link.key}
                  accessibilityRole="menuitem"
                  accessibilityLabel={link.label}
                  onPress={() => go(link.href)}
                  style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                  testID={`drawer-link-${link.key}`}
                >
                  <IconTile icon={link.icon} tone={link.tone} size="sm" />
                  <Text weight="medium" style={styles.grow}>
                    {link.label}
                  </Text>
                  <ChevronRight size={18} color={c.muted} />
                </Pressable>
              ))}
            </View>
            <View style={styles.theme}>
              <Text variant="caption" weight="semibold" accessibilityRole="header" style={styles.sectionLabel}>
                {t('theme.label')}
              </Text>
              <ThemeChooser testID="drawer-theme" />
            </View>
          </ScrollView>
          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('account.signOut')}
              accessibilityState={{ disabled: signingOut, busy: signingOut }}
              disabled={signingOut}
              onPress={() => {
                setSigningOut(true);
                void signOut().finally(() => {
                  setSigningOut(false);
                  onClose();
                });
              }}
              style={({ pressed }) => [styles.signOut, pressed && styles.signOutPressed]}
              testID="drawer-sign-out"
            >
              {signingOut ? <ActivityIndicator size="small" color={softTone.danger.foreground} /> : <LogOut size={18} color={softTone.danger.foreground} />}
              <Text weight="semibold" style={{ color: softTone.danger.foreground }}>
                {t('account.signOut')}
              </Text>
            </Pressable>
          </View>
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
  // Centred: photo on top, then the name, the contact and the role (owner request 2026-12-23); close in the corner.
  head: { alignItems: 'center', gap: 2, paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.md },
  name: { marginTop: 10, alignSelf: 'stretch', textAlign: 'center' },
  centerText: { alignSelf: 'stretch', textAlign: 'center' },
  roleBadge: { marginTop: tokens.space.sm + 4, alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 14 },
  close: {
    position: 'absolute',
    top: 0,
    right: tokens.space.md,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surfaceMuted,
  },
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: tokens.space.md, gap: tokens.space.md, paddingBottom: tokens.space.lg },
  pressed: { opacity: 0.7 },
  subscription: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    padding: tokens.space.sm + 4,
    borderRadius: tokens.radius.card,
    backgroundColor: c.primarySoft,
  },
  subscriptionIcon: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.primary,
  },
  links: { gap: tokens.space.xxs },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    minHeight: tokens.layout.touchTarget + 4,
    paddingHorizontal: tokens.space.xs,
    borderRadius: tokens.radius.control,
  },
  theme: { gap: tokens.space.sm, paddingTop: tokens.space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  sectionLabel: { textTransform: 'uppercase', letterSpacing: 0.6 },
  footer: { paddingHorizontal: tokens.space.md, paddingTop: tokens.space.sm },
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space.sm,
    minHeight: tokens.layout.touchTarget,
    borderRadius: tokens.radius.control,
    backgroundColor: softTone.danger.background,
  },
  signOutPressed: { opacity: 0.75 },
}));
