import { router, type Href } from 'expo-router';
import {
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  FileText,
  IndianRupee,
  Landmark,
  ListChecks,
  MessagesSquare,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Badge, BottomSheet, Button, ScreenHeader, SkeletonDashboard, type Tone } from '@/components/ui';
import { useDeviceLayout } from '@/navigation/deviceLayout';

import { PracticeLostNotice, PracticeSwitcher } from '@/features/chambers/components';
import { AdvocateChambers, ManageChambersLink } from '@/features/chambers/DashboardWidget';
import { useCurrentPractice } from '@/features/chambers/queries';
import type { ChamberPermission } from '@/features/chambers/types';
import { aiRoutes } from '@/features/ai/routes';
import { chatRoutes } from '@/features/chat/routes';
import { AdvocateFees } from '@/features/finance/DashboardWidgets';
import { financeRoutes } from '@/features/finance/routes';
import { CourtTrackerWidget } from '@/features/courts/CourtWidget';
import { courtRoutes } from '@/features/courts/routes';
import type { CourtTrackerWidgetData } from '@/features/courts/types';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes, taskRoutes } from '@/features/hearings/routes';
import { CoachMarks } from '@/features/onboarding/CoachMarks';
import { DashboardAnnouncements } from '@/features/announcements/components';
import { OnboardingChecklist } from '@/features/onboarding/OnboardingChecklist';
import { todayIso } from '@/features/practice/format';
import { practiceRoutes } from '@/features/practice/routes';
import { usePreferences } from '@/features/preferences/queries';
import type { DashboardWidgetPreference } from '@/features/preferences/types';
import { useHeaderAction } from '@/features/shell/headerAction';
import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ADVOCATE_WIDGETS, layoutFor, splitColumns } from './customize';
import { DashboardCustomizer } from './DashboardCustomizer';
import { formatToday } from './format';
import { AiShortcuts, ExpenseSummary, IncomeSummary, LockedWidget, MessagesSummary, TodayHearings } from './NewWidgets';
import { AdvocateCases, AdvocateClients, AdvocateDocuments, AdvocateHearings, AdvocateTasks, ViewAll } from './PracticeWidgets';
import { useAdvocateDashboard } from './queries';
import type { AdvocateDashboardData, QuickAction, QuickActionKey, Widget } from './types';
import { AccountSetupWidget, DashboardError, ModuleWidgetCard, NotificationsWidget, QuickActions, WidgetColumns } from './widgets';

/** Quick actions that open a form the user may not use in the selected practice (Phase 08). */
const ACTION_PERMISSION: Partial<Record<QuickActionKey, ChamberPermission>> = {
  new_case: 'cases.manage',
  add_client: 'cases.manage',
  add_case_note: 'cases.manage',
  schedule_hearing: 'hearings.manage',
  upload_document: 'documents.upload',
  record_income: 'finances.manage',
  record_expense: 'finances.manage',
  record_payment: 'finances.manage',
};

const VERIFICATION_TONE: Record<AdvocateDashboardData['verification_status'], Tone> = {
  unverified: 'neutral',
  pending: 'warning',
  verified: 'success',
};

/** Icons for the locked state of each widget key. */
const WIDGET_ICONS: Record<string, LucideIcon> = {
  today_hearings: CalendarCheck,
  upcoming_hearings: CalendarClock,
  active_cases: Briefcase,
  pending_tasks: ListChecks,
  recent_clients: Users,
  court_tracker: Landmark,
  income_summary: TrendingUp,
  expense_summary: TrendingDown,
  pending_fees: IndianRupee,
  recent_documents: FileText,
  unread_messages: MessagesSquare,
  ai_shortcuts: Sparkles,
  chambers: Building2,
};

/** Where each quick action leads (existing screens only). */
function actionRoutes() {
  return {
    edit_profile: '/advocate/settings' as const,
    new_case: practiceRoutes.newCase,
    add_client: practiceRoutes.newClient,
    schedule_hearing: hearingRoutes.newHearing(),
    add_task: taskRoutes.newTask(),
    create_reminder: taskRoutes.newTask({ date: todayIso() }),
    upload_document: documentRoutes.newDocument(),
    ask_legal_ai: aiRoutes.newConversation,
    new_message: chatRoutes('advocate').newChat,
    record_income: financeRoutes.newEntry('income'),
    record_expense: financeRoutes.newEntry('expense'),
    record_payment: financeRoutes.newPayment(),
  };
}

/**
 * Advocate dashboard (Phase 04; customizable in Phase 15, D3/D4). Widgets are drawn in the order the
 * person saved (GET /account/preferences), hidden ones are left out and ones they may not use are
 * shown locked with the server's reason. Data comes from GET /dashboard/advocate; widgets of modules
 * that are not built yet show an honest notice. One column on phones, two on tablets.
 */
export function AdvocateDashboardScreen() {
  const { t, i18n } = useTranslation();
  const layout = useDeviceLayout();
  const query = useAdvocateDashboard();
  const preferences = usePreferences();
  const { can } = useCurrentPractice();
  const [editing, setEditing] = useState(false);
  const [notePicker, setNotePicker] = useState(false);
  const data = query.data;
  const wide = layout.columns > 1;
  const prefs = preferences.data;

  const toggleEditing = useCallback(() => setEditing((value) => !value), []);
  useHeaderAction(prefs ? { key: 'customize', label: t(editing ? 'customize.close' : 'customize.open'), icon: SlidersHorizontal, onPress: toggleEditing, active: editing } : null);

  const subtitle = [formatToday(i18n.language), data?.practice ? t('dashboard.practiceLabel', { name: data.practice.name }) : null].filter(Boolean).join(' · ');

  /** The saved selection and order with the server's availability, else the dashboard's own list. */
  const quickActions: QuickAction[] = prefs
    ? prefs.quick_actions.selected
        .map((key) => prefs.quick_actions.catalogue.find((item) => item.key === key))
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .map((item) => ({ key: item.key as QuickActionKey, available: item.available, module: (item.module as QuickAction['module']) ?? null, reason: item.reason }))
    : (data?.quick_actions ?? []);

  const render = (entry: DashboardWidgetPreference): ReactNode => {
    if (!data) return null;
    const w = data.widgets;
    if (!entry.available) {
      return <LockedWidget key={entry.key} widget={entry} title={t(`customize.widgets.${entry.key}`)} icon={WIDGET_ICONS[entry.key] ?? SlidersHorizontal} />;
    }
    switch (entry.key) {
      case 'today_hearings':
        return <ModuleWidgetCard key={entry.key} widget={w.hearings} copyKey="today_hearings" icon={CalendarCheck} action={<ViewAll href={hearingRoutes.home()} />} renderData={(d) => <TodayHearings data={d} />} />;
      case 'upcoming_hearings':
        return <ModuleWidgetCard key={entry.key} widget={w.hearings} copyKey="hearings" icon={CalendarClock} action={<ViewAll href={hearingRoutes.home()} />} renderData={(d) => <AdvocateHearings data={d} />} />;
      case 'active_cases':
        return <ModuleWidgetCard key={entry.key} widget={w.cases} copyKey="cases" icon={Briefcase} action={<ViewAll href={practiceRoutes.cases} />} renderData={(d) => <AdvocateCases data={d} />} />;
      case 'pending_tasks':
        return <ModuleWidgetCard key={entry.key} widget={w.tasks} copyKey="tasks" icon={ListChecks} tone="warning" action={<ViewAll href={hearingRoutes.home('tasks')} />} renderData={(d) => <AdvocateTasks data={d} />} />;
      case 'recent_clients':
        return <ModuleWidgetCard key={entry.key} widget={w.clients} copyKey="clients" icon={Users} action={<ViewAll href={practiceRoutes.clients} />} renderData={(d) => <AdvocateClients data={d} />} />;
      case 'court_tracker':
        return (
          <ModuleWidgetCard<CourtTrackerWidgetData>
            key={entry.key}
            widget={w.court_tracker as Widget<CourtTrackerWidgetData>}
            copyKey="court_tracker"
            icon={Landmark}
            action={<ViewAll href={courtRoutes.home} />}
            renderData={(d) => <CourtTrackerWidget data={d} />}
          />
        );
      case 'income_summary':
        return <ModuleWidgetCard key={entry.key} widget={w.fees} copyKey="income_summary" icon={TrendingUp} tone="success" renderData={(d) => <IncomeSummary data={d} />} />;
      case 'expense_summary':
        return <ModuleWidgetCard key={entry.key} widget={w.fees} copyKey="expense_summary" icon={TrendingDown} tone="warning" renderData={(d) => <ExpenseSummary data={d} />} />;
      case 'pending_fees':
        return <ModuleWidgetCard key={entry.key} widget={w.fees} copyKey="fees" icon={IndianRupee} tone="success" renderData={(d) => <AdvocateFees data={d} />} />;
      case 'recent_documents':
        return <ModuleWidgetCard key={entry.key} widget={w.documents} copyKey="documents" icon={FileText} action={<ViewAll href={documentRoutes.documents} />} renderData={(d) => <AdvocateDocuments data={d} />} />;
      case 'unread_messages':
        return w.messages ? (
          <ModuleWidgetCard key={entry.key} widget={w.messages} copyKey="unread_messages" icon={MessagesSquare} renderData={(d) => <MessagesSummary data={d} role="advocate" />} />
        ) : null;
      case 'notifications':
        return <NotificationsWidget key={entry.key} widget={w.notifications} />;
      case 'quick_actions':
        return (
          <QuickActions
            key={entry.key}
            actions={quickActions.filter((action) => {
              const permission = ACTION_PERMISSION[action.key];
              return !permission || can(permission);
            })}
            routes={actionRoutes()}
            handlers={{ add_case_note: () => setNotePicker(true) }}
            perRow={wide ? 3 : 2}
          />
        );
      case 'ai_shortcuts':
        return <ModuleWidgetCard key={entry.key} widget={w.legal_ai} copyKey="legal_ai" icon={Sparkles} tone="accent" action={<ViewAll href={aiRoutes.home} />} renderData={(d) => <AiShortcuts data={d} />} />;
      case 'chambers':
        return w.chambers ? (
          <ModuleWidgetCard key={entry.key} widget={w.chambers} copyKey="chambers" icon={Building2} tone="accent" action={<ManageChambersLink />} renderData={(d) => <AdvocateChambers data={d} />} />
        ) : null;
      case 'account_setup':
        return <AccountSetupWidget key={entry.key} widget={w.account_setup} settingsHref="/advocate/settings" />;
      default:
        return null;
    }
  };

  const visible = layoutFor(prefs?.dashboard.widgets, ADVOCATE_WIDGETS).filter((entry) => entry.visible);
  const cards = data ? visible.map(render).filter((node) => node !== null) : [];
  const columns = splitColumns(cards);
  const recentCases = data?.widgets.cases.status === 'ready' ? data.widgets.cases.data.recent : [];

  return (
    <Screen testID="advocate-dashboard" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <View style={styles.titleRow}>
        <View style={[styles.flex, wide && styles.flexWide]}>
          <ScreenHeader title={data ? t('dashboard.welcome', { name: data.user.name }) : t('dashboard.advocateTitle')} description={subtitle} />
        </View>
        {prefs && data ? (
          <Button
            title={editing ? t('customize.close') : t('customize.open')}
            icon={SlidersHorizontal}
            variant={editing ? 'primary' : 'secondary'}
            size="sm"
            onPress={toggleEditing}
            testID="dashboard-customize"
          />
        ) : null}
      </View>
      {data ? (
        <Badge tone={VERIFICATION_TONE[data.verification_status]} icon={ShieldCheck} label={t(`account.verificationStatus.${data.verification_status}`)} testID="verification-badge" />
      ) : null}

      <PracticeLostNotice />
      <PracticeSwitcher />

      {query.isPending ? <SkeletonDashboard columns={wide ? 2 : 1} testID="dashboard-loading" /> : null}
      {query.isError ? <DashboardError onRetry={() => void query.refetch()} retrying={query.isFetching} error={query.error} /> : null}

      {data && !editing ? (
        <>
          <DashboardAnnouncements role="advocate" />
          <OnboardingChecklist role="advocate" />
          <CoachMarks role="advocate" />
        </>
      ) : null}

      {data && editing && prefs ? (
        <DashboardCustomizer preferences={prefs} registry={ADVOCATE_WIDGETS} withQuickActions onDone={() => setEditing(false)} />
      ) : data ? (
        <WidgetColumns wide={wide} single={cards} left={columns.left} right={columns.right} />
      ) : null}

      <BottomSheet visible={notePicker} onClose={() => setNotePicker(false)} title={t('dashboard.notePicker.title')} description={t('dashboard.notePicker.description')} testID="note-picker">
        {recentCases.map((item) => (
          <Pressable
            key={item.uuid}
            accessibilityRole="link"
            accessibilityLabel={item.title}
            onPress={() => {
              setNotePicker(false);
              router.push(`${practiceRoutes.case(item.uuid) as string}?tab=notes` as Href);
            }}
            style={({ pressed }) => [styles.pickRow, pressed && styles.pickPressed]}
            testID={`note-case-${item.uuid}`}
          >
            <Text weight="semibold" numberOfLines={1}>
              {item.title}
            </Text>
            {item.case_number ? <Text variant="caption">{item.case_number}</Text> : null}
          </Pressable>
        ))}
        <Button
          title={t('dashboard.notePicker.allCases')}
          variant="secondary"
          onPress={() => {
            setNotePicker(false);
            router.push(practiceRoutes.cases);
          }}
          testID="note-picker-all"
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: tokens.space.sm },
    flex: { minWidth: 0, flexBasis: '100%', flexGrow: 1, flexShrink: 1 },
    flexWide: { flexBasis: 0 },
    pickRow: {
      gap: tokens.space.xxs,
      minHeight: tokens.layout.touchTarget,
      justifyContent: 'center',
      paddingHorizontal: tokens.space.sm + 4,
      paddingVertical: tokens.space.sm,
      borderRadius: tokens.radius.control,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.color.border,
    },
    pickPressed: { backgroundColor: tokens.color.primarySoft },
  }),
);
