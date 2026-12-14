import { Briefcase, CalendarClock, FileText, Gauge, MessagesSquare, Scale, SlidersHorizontal, Wallet, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Button, ScreenHeader, SkeletonDashboard } from '@/components/ui';
import { useDeviceLayout } from '@/navigation/deviceLayout';

import { documentRoutes } from '@/features/documents/routes';
import { ClientPayments } from '@/features/finance/DashboardWidgets';
import { CoachMarks } from '@/features/onboarding/CoachMarks';
import { DashboardAnnouncements } from '@/features/announcements/components';
import { OnboardingChecklist } from '@/features/onboarding/OnboardingChecklist';
import { practiceRoutes } from '@/features/practice/routes';
import { usePreferences } from '@/features/preferences/queries';
import type { DashboardWidgetPreference } from '@/features/preferences/types';
import { useHeaderAction } from '@/features/shell/headerAction';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { CLIENT_WIDGETS, layoutFor, splitColumns } from './customize';
import { DashboardCustomizer } from './DashboardCustomizer';
import { formatToday } from './format';
import { ClientCaseStatusChart, LockedWidget, MessagesSummary } from './NewWidgets';
import { ClientAdvocates, ClientMyCases, ClientNextHearing, ClientSharedDocuments, ViewAll } from './PracticeWidgets';
import { useClientDashboard } from './queries';
import { AccountSetupWidget, DashboardError, ModuleWidgetCard, NotificationsWidget, WidgetColumns } from './widgets';

const WIDGET_ICONS: Record<string, LucideIcon> = {
  next_hearing: CalendarClock,
  my_cases: Briefcase,
  case_status: Gauge,
  my_advocate: Scale,
  shared_documents: FileText,
  my_fees: Wallet,
  unread_messages: MessagesSquare,
};

/**
 * Client dashboard (Phase 04; customizable in Phase 15, D3). Cases linked through accepted
 * invitations, the next hearing date, status counts, the advocate, shared documents, fees,
 * messages, notifications and account setup, in the order the person saved.
 */
export function ClientDashboardScreen() {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const query = useClientDashboard();
  const preferences = usePreferences();
  const [editing, setEditing] = useState(false);
  const data = query.data;
  const prefs = preferences.data;
  const wide = layout.columns > 1;

  const toggleEditing = useCallback(() => setEditing((value) => !value), []);
  useHeaderAction(prefs ? { key: 'customize', label: t(editing ? 'customize.close' : 'customize.open'), icon: SlidersHorizontal, onPress: toggleEditing, active: editing } : null);

  const render = (entry: DashboardWidgetPreference): ReactNode => {
    if (!data) return null;
    const w = data.widgets;
    if (!entry.available) return <LockedWidget key={entry.key} widget={entry} title={t(`customize.widgets.${entry.key}`)} icon={WIDGET_ICONS[entry.key] ?? SlidersHorizontal} />;
    switch (entry.key) {
      case 'my_cases':
        return (
          <ModuleWidgetCard
            key={entry.key}
            widget={w.cases}
            copyKey="my_cases"
            icon={Briefcase}
            action={w.cases.status === 'ready' && w.cases.data.items.length > 0 ? <ViewAll href={practiceRoutes.myCases} /> : undefined}
            renderData={(d) => <ClientMyCases data={d} />}
          />
        );
      case 'next_hearing':
        return <ModuleWidgetCard key={entry.key} widget={w.next_hearing} copyKey="next_hearing" icon={CalendarClock} renderData={(d) => <ClientNextHearing data={d} />} />;
      case 'case_status':
        return <ModuleWidgetCard key={entry.key} widget={w.case_status} copyKey="case_status" icon={Gauge} renderData={(d) => <ClientCaseStatusChart data={d} />} />;
      case 'my_advocate':
        return <ModuleWidgetCard key={entry.key} widget={w.advocate} copyKey="advocate" icon={Scale} tone="accent" renderData={(d) => <ClientAdvocates data={d} />} />;
      case 'shared_documents':
        return (
          <ModuleWidgetCard key={entry.key} widget={w.documents} copyKey="shared_documents" icon={FileText} action={<ViewAll href={documentRoutes.myDocuments} />} renderData={(d) => <ClientSharedDocuments data={d} />} />
        );
      case 'my_fees':
        return <ModuleWidgetCard key={entry.key} widget={w.payments} copyKey="payments" icon={Wallet} tone="success" renderData={(d) => <ClientPayments data={d} />} />;
      case 'unread_messages':
        return w.messages ? <ModuleWidgetCard key={entry.key} widget={w.messages} copyKey="unread_messages" icon={MessagesSquare} renderData={(d) => <MessagesSummary data={d} role="client" />} /> : null;
      case 'notifications':
        return <NotificationsWidget key={entry.key} widget={w.notifications} />;
      case 'account_setup':
        return <AccountSetupWidget key={entry.key} widget={w.account_setup} settingsHref="/client/settings" />;
      default:
        return null;
    }
  };

  const visible = layoutFor(prefs?.dashboard.widgets, CLIENT_WIDGETS).filter((entry) => entry.visible);
  const cards = data ? visible.map(render).filter((node) => node !== null) : [];
  const columns = splitColumns(cards);

  return (
    <Screen testID="client-dashboard" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={styles.titleRow}>
        <View style={[styles.flex, wide && styles.flexWide]}>
          <ScreenHeader
            title={data ? t('dashboard.welcome', { name: data.user.name }) : t('dashboard.clientTitle')}
            description={`${formatToday(i18n.language)} · ${t('dashboard.clientIntro')}`}
          />
        </View>
        {prefs && data ? (
          <Button title={editing ? t('customize.close') : t('customize.open')} icon={SlidersHorizontal} variant={editing ? 'primary' : 'secondary'} size="sm" onPress={toggleEditing} testID="dashboard-customize" />
        ) : null}
      </View>

      {query.isPending ? <SkeletonDashboard columns={wide ? 2 : 1} testID="dashboard-loading" /> : null}
      {query.isError ? <DashboardError onRetry={() => void query.refetch()} retrying={query.isFetching} error={query.error} /> : null}

      {data && !editing ? (
        <>
          <DashboardAnnouncements role="client" />
          <OnboardingChecklist role="client" />
          <CoachMarks role="client" />
        </>
      ) : null}

      {data && editing && prefs ? (
        <DashboardCustomizer preferences={prefs} registry={CLIENT_WIDGETS} withQuickActions={false} onDone={() => setEditing(false)} />
      ) : data ? (
        <WidgetColumns wide={wide} single={cards} left={columns.left} right={columns.right} />
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: tokens.space.sm },
    flex: { minWidth: 0, flexBasis: '100%', flexGrow: 1, flexShrink: 1 },
    flexWide: { flexBasis: 0 },
  }),
);
