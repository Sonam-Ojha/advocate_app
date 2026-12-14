/**
 * Widget renderers added in Phase 15 (D3). Every figure comes from the existing dashboard payload
 * (and `widgets.messages`); nothing is computed that the server did not send.
 */
import { Link } from 'expo-router';
import { FileSearch, Lock, MessageSquarePlus, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, BarChart, Button, DonutChart } from '@/components/ui';
import { aiRoutes } from '@/features/ai/routes';
import { billingRoutes } from '@/features/billing/routes';
import { UnreadBadge } from '@/features/chat/components';
import { chatRoutes } from '@/features/chat/routes';
import { StatGrid } from '@/features/finance/components';
import { formatMoney } from '@/features/finance/format';
import type { FeesWidgetData } from '@/features/finance/types';
import { hearingRoutes } from '@/features/hearings/routes';
import { LinkRow } from '@/features/practice/components';
import { todayIso } from '@/features/practice/format';
import type { DashboardWidgetPreference } from '@/features/preferences/types';
import { formatTime } from '@/lib/dates';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { AdvocateLegalAi, ClientCaseStatus, EmptyLine, Figures, List } from './PracticeWidgets';
import type { CaseStatusWidgetData, HearingsWidgetData, LegalAiWidgetData, MessagesWidgetData } from './types';
import { DashboardWidget } from './widgets';

/** Hearings listed for today (from the hearings widget). */
export function TodayHearings({ data, today = todayIso() }: { data: HearingsWidgetData; today?: string }) {
  const { t, i18n } = useTranslation();
  const items = data.items.filter((item) => item.date === today);
  return (
    <>
      <Figures
        items={[
          { label: t('practice.relative.today'), value: data.today },
          { label: t('dashboard.figures.overdue'), value: data.overdue, danger: data.overdue > 0 },
        ]}
      />
      {items.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.today_hearings.empty')}</EmptyLine>
      ) : (
        <List>
          {items.map((item, index) => (
            <LinkRow key={item.hearing_uuid} href={hearingRoutes.hearing(item.hearing_uuid)} first={index === 0} label={item.title}>
              <Text weight="semibold" numberOfLines={1}>
                {item.title}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {[item.court_name, item.courtroom, item.purpose].filter(Boolean).join(' · ')}
              </Text>
              {item.time ? (
                <Text variant="label" tone="primary">
                  {formatTime(item.time, i18n.language)}
                </Text>
              ) : null}
            </LinkRow>
          ))}
        </List>
      )}
    </>
  );
}

/** Unread chat messages and the latest conversations (names only, never message text). */
export function MessagesSummary({ data, role }: { data: MessagesWidgetData; role: 'advocate' | 'client' }) {
  const { t } = useTranslation();
  const routes = chatRoutes(role);
  return (
    <>
      <Figures items={[{ label: t('dashboard.widgets.unread_messages.unread'), value: data.unread_total }]} />
      {data.conversations.length === 0 ? (
        <EmptyLine>{t('dashboard.widgets.unread_messages.empty')}</EmptyLine>
      ) : (
        <List>
          {data.conversations.map((item, index) => (
            <LinkRow key={item.uuid} href={routes.conversation(item.uuid)} first={index === 0} label={item.unread > 0 ? `${item.title}, ${t('chat.unreadCount', { count: item.unread, defaultValue: String(item.unread) })}` : item.title} testID={`widget-chat-${item.uuid}`}>
              <View style={styles.rowLine}>
                <Text weight={item.unread > 0 ? 'semibold' : 'medium'} numberOfLines={1} style={styles.flex}>
                  {item.title}
                </Text>
                {item.unread > 0 ? <UnreadBadge count={item.unread} /> : null}
              </View>
            </LinkRow>
          ))}
        </List>
      )}
      <Link href={role === 'advocate' ? routes.newChat : routes.home()} asChild>
        <Button title={t(role === 'advocate' ? 'dashboard.widgets.unread_messages.new' : 'dashboard.widgets.unread_messages.open')} icon={MessageSquarePlus} variant="ghost" size="sm" style={styles.alignStart} />
      </Link>
    </>
  );
}

function money(minor: number | undefined, currency: string | undefined, language: string | undefined): string {
  return formatMoney(minor ?? 0, currency ?? 'INR', language);
}

/** This month's money received, beside the expenses (both reported by the server). */
export function IncomeSummary({ data }: { data: FeesWidgetData }) {
  const { t, i18n } = useTranslation();
  if (!data.can_view) return <Text variant="small">{t('dashboard.widgets.fees.noAccess')}</Text>;
  const received = data.received_this_month_minor ?? 0;
  const expenses = data.expense_this_month_minor ?? 0;
  const format = (minor: number) => money(minor, data.currency, i18n.language);
  return (
    <View style={styles.gap} testID="income-summary">
      <StatGrid items={[{ key: 'income-received', label: t('dashboard.widgets.fees.received'), value: format(received), tone: 'success' }]} />
      <BarChart
        title={t('dashboard.widgets.income_summary.chart')}
        data={[
          { label: t('dashboard.widgets.fees.received'), value: received / 100, color: 'success' },
          { label: t('dashboard.widgets.fees.expenses'), value: expenses / 100, color: 'warning' },
        ]}
        format={(value) => format(Math.round(value * 100))}
        height={96}
        testID="income-chart"
      />
    </View>
  );
}

/** This month's expenses and what is left after them. */
export function ExpenseSummary({ data }: { data: FeesWidgetData }) {
  const { t, i18n } = useTranslation();
  if (!data.can_view) return <Text variant="small">{t('dashboard.widgets.fees.noAccess')}</Text>;
  const received = data.received_this_month_minor ?? 0;
  const expenses = data.expense_this_month_minor ?? 0;
  const format = (minor: number) => money(minor, data.currency, i18n.language);
  return (
    <StatGrid
      testID="expense-summary"
      items={[
        { key: 'expense-month', label: t('dashboard.widgets.fees.expenses'), value: format(expenses) },
        { key: 'expense-net', label: t('dashboard.widgets.expense_summary.net'), value: format(received - expenses), tone: received - expenses < 0 ? 'danger' : 'default' },
      ]}
    />
  );
}

/** The Legal AI summary with shortcuts to a new question and to asking about a document. */
export function AiShortcuts({ data }: { data: LegalAiWidgetData }) {
  const { t } = useTranslation();
  return (
    <>
      <AdvocateLegalAi data={data} />
      {data.available ? (
        <View style={styles.shortcuts}>
          <Link href={aiRoutes.home} asChild>
            <Button title={t('dashboard.widgets.ai_shortcuts.history')} icon={Sparkles} variant="secondary" size="sm" testID="ai-shortcut-history" />
          </Link>
          <Link href={aiRoutes.newConversation} asChild>
            <Button title={t('dashboard.widgets.ai_shortcuts.research')} icon={FileSearch} variant="secondary" size="sm" testID="ai-shortcut-research" />
          </Link>
        </View>
      ) : null}
    </>
  );
}

/** Case status figures and a donut of the same numbers. */
export function ClientCaseStatusChart({ data }: { data: CaseStatusWidgetData }) {
  const { t } = useTranslation();
  return (
    <>
      <ClientCaseStatus data={data} />
      <DonutChart
        title={t('dashboard.widgets.case_status.title')}
        size={112}
        data={[
          { label: t('practice.status.active', { defaultValue: 'Active' }), value: data.active, color: 'primary' },
          { label: t('practice.status.pending', { defaultValue: 'Pending' }), value: data.pending, color: 'warning' },
          { label: t('practice.status.closed', { defaultValue: 'Closed' }), value: data.closed, color: 'mutedStrong' },
        ]}
        testID="case-status-chart"
      />
    </>
  );
}

/** A widget the person may not use right now (the server says why). Never shows figures. */
export function LockedWidget({ widget, title, icon }: { widget: DashboardWidgetPreference; title: string; icon: typeof Lock }) {
  const { t } = useTranslation();
  const reason = widget.reason ?? (widget.module ? 'module' : 'other');
  return (
    <DashboardWidget icon={icon} tone="neutral" title={title} testID={`widget-locked-${widget.key}`}>
      <View style={styles.locked} accessible accessibilityLabel={`${title}: ${t(`customize.locked.${reason}`, { defaultValue: t('customize.locked.other') })}`}>
        <Badge icon={Lock} label={t(`customize.reasons.${reason}`, { defaultValue: t('customize.reasons.other') })} />
        <Text variant="small">{t(`customize.locked.${reason}`, { defaultValue: t('customize.locked.other') })}</Text>
        {reason === 'subscription' ? (
          <Link href={billingRoutes.plans} asChild>
            <Button title={t('billing.actions.viewPlans')} variant="secondary" size="sm" style={styles.alignStart} />
          </Link>
        ) : null}
      </View>
    </DashboardWidget>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    gap: { gap: tokens.space.sm + 4 },
    flex: { flex: 1, minWidth: 0 },
    rowLine: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
    alignStart: { alignSelf: 'flex-start' },
    shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    locked: {
      gap: tokens.space.sm,
      padding: tokens.space.md,
      borderRadius: tokens.radius.control,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surfaceMuted,
    },
  }),
);
