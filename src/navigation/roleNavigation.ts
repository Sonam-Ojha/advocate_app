import { Bell, Briefcase, CalendarClock, FileText, LayoutDashboard, Menu, MessagesSquare, Sparkles, UserRound, Users, type LucideIcon } from 'lucide-react-native';

import type { Role } from '@/features/auth/types';

export interface TabDefinition {
  /** Route file name inside the role folder (e.g. "index", "cases"). */
  name: string;
  /** i18n key in the `common` namespace. */
  labelKey: string;
  /** Lucide icon (same icon names as the web portal navigation). */
  icon: LucideIcon;
  /** The route is a folder with its own stack (list → detail → form); the tab hides its header. */
  stack?: boolean;
  /**
   * A route of the area without a button in the tab bar (Phase 14: Hearings, Documents). It stays
   * reachable from More, the drawer, the dashboard and the case screens.
   */
  hidden?: boolean;
}

export interface RoleNavigation {
  role: Role;
  titleKey: string;
  tabs: TabDefinition[];
}

/**
 * Role-based navigation. Each role gets its own route folder
 * (src/app/advocate, src/app/client) and tab set; adding a module means
 * adding a route file and a tab entry here.
 */
export const advocateNavigation: RoleNavigation = {
  role: 'advocate',
  titleKey: 'portal.advocate',
  // Phase 14 (D7): Dashboard, Cases, Clients, Chat, More. "More" is the former Settings stack
  // (same /advocate/settings/… paths) with links to Hearings, Documents, the community, groups,
  // chat settings and the text size.
  tabs: [
    { name: 'index', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    { name: 'cases', labelKey: 'nav.cases', icon: Briefcase, stack: true },
    { name: 'clients', labelKey: 'nav.clients', icon: Users, stack: true },
    { name: 'chat', labelKey: 'nav.chat', icon: MessagesSquare, stack: true },
    { name: 'settings', labelKey: 'nav.more', icon: Menu, stack: true },
    { name: 'hearings', labelKey: 'nav.hearings', icon: CalendarClock, stack: true, hidden: true },
    { name: 'documents', labelKey: 'nav.documents', icon: FileText, stack: true, hidden: true },
    // The Legal AI assistant, the notifications and the profile belong to no tab, so no tab is highlighted (owner request 2026-12-22).
    { name: 'ai', labelKey: 'ai.title', icon: Sparkles, stack: true, hidden: true },
    { name: 'notifications', labelKey: 'shell.notifications.title', icon: Bell, stack: true, hidden: true },
    { name: 'profile', labelKey: 'account.profileTitle', icon: UserRound, stack: true, hidden: true },
  ],
};

export const clientNavigation: RoleNavigation = {
  role: 'client',
  titleKey: 'portal.client',
  // Phase 14 (D7): Dashboard, Cases, Chat, More; Documents stays a route (More, dashboard, cases).
  tabs: [
    { name: 'index', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    { name: 'cases', labelKey: 'nav.cases', icon: Briefcase, stack: true },
    { name: 'chat', labelKey: 'nav.chat', icon: MessagesSquare, stack: true },
    { name: 'settings', labelKey: 'nav.more', icon: Menu, stack: true },
    { name: 'documents', labelKey: 'nav.documents', icon: FileText, stack: true, hidden: true },
    { name: 'notifications', labelKey: 'shell.notifications.title', icon: Bell, stack: true, hidden: true },
    { name: 'profile', labelKey: 'account.profileTitle', icon: UserRound, stack: true, hidden: true },
  ],
};

/** The tabs that have a button in the tab bar. */
export function visibleTabs(navigation: RoleNavigation): TabDefinition[] {
  return navigation.tabs.filter((tab) => !tab.hidden);
}
