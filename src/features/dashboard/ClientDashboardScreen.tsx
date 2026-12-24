import { Briefcase, CalendarClock, FileText, Gauge, MessagesSquare, Scale, SlidersHorizontal, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { ScreenHeader, SkeletonDashboard } from '@/components/ui';
import { useDeviceLayout } from '@/navigation/deviceLayout';

import { documentRoutes } from '@/features/documents/routes';
import { practiceRoutes } from '@/features/practice/routes';
import { usePreferences } from '@/features/preferences/queries';
import type { DashboardWidgetPreference } from '@/features/preferences/types';

import { CLIENT_WIDGETS, fixedLayout, splitColumns } from './customize';
import { formatToday } from './format';
import { ClientCaseStatusChart, LockedWidget } from './NewWidgets';
import { ClientDashboardHero } from './DashboardHero';
import { ClientMyCases, ClientSharedDocuments, ViewAll } from './PracticeWidgets';
import { useClientDashboard } from './queries';
import { DashboardError, ModuleWidgetCard, WidgetColumns } from './widgets';

const WIDGET_ICONS: Record<string, LucideIcon> = {
  next_hearing: CalendarClock,
  my_cases: Briefcase,
  case_status: Gauge,
  my_advocate: Scale,
  shared_documents: FileText,
  unread_messages: MessagesSquare,
};

/**
 * Client dashboard (Phase 04; fixed layout since 2026-12-16). A card at the top like the
 * advocate's (2026-12-23): the greeting, their advocate (call, message, email) and the next
 * hearing; then cases linked through accepted invitations, status counts and shared
 * documents. Until the advocate adds a case only the top card and "My cases" show.
 */
export function ClientDashboardScreen() {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const query = useClientDashboard();
  const preferences = usePreferences();
  const data = query.data;
  const prefs = preferences.data;
  const wide = layout.columns > 1;


  const noCases = data?.widgets.cases.status === 'ready' && data.widgets.cases.data.total === 0;
  const noDocuments = data?.widgets.documents.status === 'ready' && data.widgets.documents.data.total === 0;

  const render = (entry: DashboardWidgetPreference): ReactNode => {
    if (!data) return null;
    const w = data.widgets;
    // The advocate and the next hearing are on the card at the top.
    if (entry.key === 'my_advocate' || entry.key === 'next_hearing') return null;
    if (noCases && (entry.key === 'case_status' || (entry.key === 'shared_documents' && noDocuments))) return null;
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
      case 'case_status':
        return <ModuleWidgetCard key={entry.key} widget={w.case_status} copyKey="case_status" icon={Gauge} renderData={(d) => <ClientCaseStatusChart data={d} />} />;
      case 'shared_documents':
        return (
          <ModuleWidgetCard key={entry.key} widget={w.documents} copyKey="shared_documents" icon={FileText} action={<ViewAll href={documentRoutes.myDocuments} />} renderData={(d) => <ClientSharedDocuments data={d} />} />
        );
      default:
        return null;
    }
  };

  const visible = fixedLayout(prefs?.dashboard.widgets, CLIENT_WIDGETS);
  const cards = data ? visible.map(render).filter((node) => node !== null) : [];
  const columns = splitColumns(cards);

  return (
    <Screen testID="client-dashboard" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      {data ? (
        <ClientDashboardHero data={data} subtitle={formatToday(i18n.language)} />
      ) : (
        <ScreenHeader title={t('dashboard.clientTitle')} description={formatToday(i18n.language)} />
      )}

      {query.isPending ? <SkeletonDashboard columns={wide ? 2 : 1} testID="dashboard-loading" /> : null}
      {query.isError ? <DashboardError onRetry={() => void query.refetch()} retrying={query.isFetching} error={query.error} /> : null}

      {data ? <WidgetColumns wide={wide} single={cards} left={columns.left} right={columns.right} /> : null}
    </Screen>
  );
}
