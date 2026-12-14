import { Link, type Href } from 'expo-router';
import {
  BellOff,
  Bell,
  CalendarPlus,
  CheckCheck,
  Circle,
  CircleCheck,
  Clock,
  FolderPlus,
  ListPlus,
  Sparkles,
  Upload,
  UserCheck,
  MessageSquarePlus,
  UserCog,
  UserPlus,
  NotebookPen,
  TrendingUp,
  TrendingDown,
  IndianRupee,
  AlarmClock,
  type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type DimensionValue, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, IconTile, Notice, SkeletonDashboard, type Tone } from '@/components/ui';
import { ErrorState, loadErrorKind, serverMessage } from '@/components/ui/States';
import { tokens } from '@/theme/tokens';

import { formatDateTime } from './format';
import { useMarkAllNotificationsRead } from './queries';
import type { AccountSetupData, NotificationsData, QuickAction, QuickActionKey, Widget } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

interface DashboardWidgetProps {
  icon: LucideIcon;
  tone?: Tone;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  testID?: string;
}

/** Dashboard card: icon, title, description and a body (same structure as the web widget). */
export function DashboardWidget({ icon, tone = 'primary', title, description, action, children, testID }: DashboardWidgetProps) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.header}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <View style={styles.headerText}>
          <Text variant="label" weight="semibold" accessibilityRole="header">
            {title}
          </Text>
          {description ? <Text variant="small">{description}</Text> : null}
        </View>
      </View>
      {action}
      {children}
    </Card>
  );
}

/** Honest notice for a widget whose module is not built yet. Never shows numbers. */
export function UnavailableNotice({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.unavailable}>
      <Badge icon={Clock} label={t('dashboard.unavailableLabel')} />
      <Text variant="small">{message}</Text>
    </View>
  );
}

/** Widget backed by a product module: real content when ready, otherwise the notice. */
export function ModuleWidgetCard<T = Record<string, unknown>>({
  widget,
  copyKey,
  icon,
  tone,
  renderData,
  action,
  testID,
}: {
  widget: Widget<T>;
  /** Key under `dashboard.widgets.*` for the title, description and notice. */
  copyKey: string;
  icon: LucideIcon;
  tone?: Tone;
  renderData?: (data: T) => ReactNode;
  /** Shown under the title only when the module is ready (e.g. "View all"). */
  action?: ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  return (
    <DashboardWidget
      icon={icon}
      tone={tone}
      title={t(`dashboard.widgets.${copyKey}.title`)}
      description={t(`dashboard.widgets.${copyKey}.description`)}
      action={widget.status === 'ready' ? action : undefined}
      testID={testID ?? `widget-${copyKey}`}
    >
      {widget.status === 'ready' ? (
        (renderData?.(widget.data) ?? null)
      ) : (
        <UnavailableNotice message={t(`dashboard.widgets.${copyKey}.unavailable`)} />
      )}
    </DashboardWidget>
  );
}

/** Latest account notifications (real data) with "Mark all as read". */
export function NotificationsWidget({ widget }: { widget: Widget<NotificationsData> }) {
  const { t, i18n } = useTranslation();
  const markAll = useMarkAllNotificationsRead();
  const data = widget.status === 'ready' ? widget.data : { unread_count: 0, items: [] };
  const unread = data.unread_count;

  return (
    <DashboardWidget
      icon={Bell}
      title={t('dashboard.notifications.title')}
      description={unread > 0 ? t('dashboard.notifications.unread', { count: unread }) : t('dashboard.notifications.description')}
      action={
        unread > 0 ? (
          <Button
            title={t('dashboard.notifications.markAllRead')}
            variant="ghost"
            size="sm"
            icon={CheckCheck}
            loading={markAll.isPending}
            onPress={() => markAll.mutate()}
            style={styles.alignStart}
          />
        ) : null
      }
      testID="widget-notifications"
    >
      {markAll.isError ? <Notice tone="danger" message={t('errors.genericBody')} /> : null}
      {data.items.length === 0 ? (
        <View style={styles.emptyList}>
          <BellOff size={20} color={c.muted} />
          <Text variant="label">{t('dashboard.notifications.empty')}</Text>
          <Text variant="small" style={styles.center}>
            {t('dashboard.notifications.emptyBody')}
          </Text>
        </View>
      ) : (
        <View>
          {data.items.map((item, index) => (
            <View
              key={item.id}
              style={[styles.notification, index > 0 && styles.divider]}
              accessible
              accessibilityLabel={`${item.read ? '' : `${t('dashboard.notifications.unreadLabel')}: `}${item.title}. ${item.body}`}
              testID={`notification-${item.id}`}
            >
              <View style={[styles.dot, !item.read && styles.dotUnread]} />
              <View style={styles.flex}>
                <Text variant="label" weight={item.read ? 'medium' : 'semibold'}>
                  {item.title}
                </Text>
                {item.body ? <Text variant="small">{item.body}</Text> : null}
                {item.created_at ? <Text variant="caption">{formatDateTime(item.created_at, i18n.language)}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      )}
    </DashboardWidget>
  );
}

/** Account setup checklist built from the user's real profile, linking to Settings. */
export function AccountSetupWidget({ widget, settingsHref }: { widget: Widget<AccountSetupData>; settingsHref: Href }) {
  const { t } = useTranslation();
  if (widget.status !== 'ready') return null;
  const { completed, total, items } = widget.data;
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100);
  const progress = t('dashboard.setup.progress', { completed, total });

  return (
    <DashboardWidget
      icon={UserCheck}
      tone="success"
      title={t('dashboard.setup.title')}
      description={t('dashboard.setup.description')}
      testID="widget-account-setup"
    >
      <View style={styles.progressRow}>
        <Text variant="label">{progress}</Text>
        <Text variant="small">{percent}%</Text>
      </View>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={t('dashboard.setup.title')}
        accessibilityValue={{ min: 0, max: total, now: completed, text: progress }}
        testID="setup-progress"
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <View style={styles.checklist}>
        {items.map((item) => (
          <View
            key={item.key}
            style={styles.checkItem}
            accessible
            accessibilityLabel={`${t(`dashboard.setup.items.${item.key}`)} (${item.done ? t('dashboard.setup.done') : t('dashboard.setup.todo')})`}
          >
            {item.done ? <CircleCheck size={18} color={c.successStrong} /> : <Circle size={18} color={c.muted} />}
            <Text variant="small" tone={item.done ? 'muted' : 'default'} style={styles.flex}>
              {t(`dashboard.setup.items.${item.key}`)}
            </Text>
          </View>
        ))}
      </View>
      {completed < total ? (
        <Link href={settingsHref} asChild>
          <Button title={t('dashboard.setup.open')} variant="secondary" size="sm" style={styles.alignStart} />
        </Link>
      ) : (
        <Text variant="label" tone="success">
          {t('dashboard.setup.complete')}
        </Text>
      )}
    </DashboardWidget>
  );
}

const ACTION_ICONS: Record<QuickActionKey, LucideIcon> = {
  add_task: ListPlus,
  edit_profile: UserCog,
  new_case: FolderPlus,
  add_client: UserPlus,
  schedule_hearing: CalendarPlus,
  upload_document: Upload,
  ask_legal_ai: Sparkles,
  new_message: MessageSquarePlus,
  add_case_note: NotebookPen,
  record_income: TrendingUp,
  record_expense: TrendingDown,
  record_payment: IndianRupee,
  create_reminder: AlarmClock,
};

/** Short reason on a disabled tile: the server's reason, or "Later phase" for a module not built yet. */
export function unavailableBadge(action: Pick<QuickAction, 'reason' | 'module'>, t: TFunction): string {
  if (action.reason) return t(`customize.reasons.${action.reason}`, { defaultValue: t('customize.reasons.other') });
  return t('dashboard.laterBadge');
}

function isKnownAction(key: string): key is QuickActionKey {
  return Object.prototype.hasOwnProperty.call(ACTION_ICONS, key);
}

/**
 * Shortcut tiles. Actions whose module is not built yet are shown disabled
 * with a "Later phase" badge; they never open a non-working form. Keys this
 * app version does not know (added by a newer backend) are skipped.
 */
export function QuickActions({
  actions,
  routes,
  handlers = {},
  perRow,
}: {
  actions: QuickAction[];
  routes: Partial<Record<QuickActionKey, Href>>;
  /** Actions that open something on the dashboard itself (e.g. the case picker for a note). */
  handlers?: Partial<Record<QuickActionKey, () => void>>;
  perRow: 2 | 3;
}) {
  const { t } = useTranslation();
  const width: DimensionValue = perRow === 3 ? '31.5%' : '48%';

  return (
    <Card padding="lg" testID="quick-actions">
      <View>
        <Text variant="heading" accessibilityRole="header">
          {t('dashboard.quickActions.title')}
        </Text>
        <Text variant="small">{t('dashboard.quickActions.description')}</Text>
      </View>
      <View style={styles.tiles}>
        {actions.filter((action) => isKnownAction(action.key)).map((action) => {
          const Icon = ACTION_ICONS[action.key];
          const label = t(`dashboard.quickActions.${action.key}`);
          const href = routes[action.key];
          const handler = handlers[action.key];
          if (action.available && handler) {
            return (
              <LinkTile key={action.key} accessibilityRole="button" accessibilityLabel={label} width={width} onPress={handler} testID={`action-${action.key}`}>
                <IconTile icon={Icon} size="sm" />
                <Text variant="label">{label}</Text>
              </LinkTile>
            );
          }
          if (action.available && href) {
            return (
              <Link key={action.key} href={href} asChild>
                <LinkTile accessibilityRole="link" accessibilityLabel={label} width={width} testID={`action-${action.key}`}>
                  <IconTile icon={Icon} size="sm" />
                  <Text variant="label">{label}</Text>
                </LinkTile>
              </Link>
            );
          }
          return (
            <View
              key={action.key}
              style={[styles.tile, styles.tileDisabled, { width }]}
              accessible
              accessibilityRole="button"
              // aria-disabled works on native and in react-native-web (which ignores accessibilityState on a View).
              aria-disabled
              accessibilityLabel={`${label}, ${unavailableBadge(action, t)}`}
              testID={`action-${action.key}`}
            >
              <IconTile icon={Icon} tone="neutral" size="sm" />
              <Text variant="label" tone="muted">
                {label}
              </Text>
              <Badge label={unavailableBadge(action, t)} />
            </View>
          );
        })}
      </View>
    </Card>
  );
}

/**
 * Tile used as the child of `<Link asChild>`. It builds its own pressed style
 * (like `Button`), because on the web `Link asChild` drops a style function
 * passed to the child, which left the tile unstyled.
 */
function LinkTile({ width, style: _linkStyle, ...props }: PressableProps & { width: DimensionValue }) {
  return <Pressable {...props} style={({ pressed }) => [styles.tile, { width }, pressed && styles.tilePressed]} />;
}

export function DashboardLoading() {
  return (
    <View testID="dashboard-loading">
      <SkeletonDashboard />
    </View>
  );
}

export function DashboardError({ onRetry, retrying, error }: { onRetry: () => void; retrying: boolean; error?: unknown }) {
  const { t } = useTranslation();
  const offline = loadErrorKind(error) === 'offline';
  return (
    <Card padding="lg">
      <ErrorState
        offline={offline}
        title={offline ? undefined : t('dashboard.loadError')}
        message={offline ? undefined : serverMessage(error)}
        onRetry={onRetry}
        retrying={retrying}
        testID="dashboard-error"
      />
    </Card>
  );
}

/** Splits widgets into two columns on wide screens; one column on phones keeps list order. */
export function WidgetColumns({ wide, left, right, single }: { wide: boolean; left: ReactNode[]; right: ReactNode[]; single: ReactNode[] }) {
  if (!wide)
    return (
      <View style={styles.column} testID="widget-columns-single">
        {single}
      </View>
    );
  return (
    <View style={styles.columns} testID="widget-columns-two">
      <View style={[styles.column, styles.flex]}>{left}</View>
      <View style={[styles.column, styles.flex]}>{right}</View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm + 4 },
  headerText: { flex: 1, gap: tokens.space.xxs },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  alignStart: { alignSelf: 'flex-start' },
  unavailable: {
    gap: tokens.space.sm,
    padding: tokens.space.md,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.border,
    backgroundColor: c.background,
  },
  emptyList: { alignItems: 'center', gap: tokens.space.xs, paddingVertical: tokens.space.md },
  notification: { flexDirection: 'row', gap: tokens.space.sm + 4, paddingVertical: tokens.space.sm + 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  dot: { width: 8, height: 8, borderRadius: tokens.radius.pill, marginTop: 6 },
  dotUnread: { backgroundColor: c.primary },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 8, borderRadius: tokens.radius.pill, backgroundColor: c.surfaceMuted, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: tokens.radius.pill, backgroundColor: c.success },
  checklist: { gap: tokens.space.sm + 2 },
  checkItem: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm + 4 },
  tile: {
    gap: tokens.space.sm,
    padding: tokens.space.sm + 4,
    minHeight: 96,
    borderRadius: tokens.radius.control,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  tilePressed: { backgroundColor: c.primarySoft, borderColor: c.primary },
  tileDisabled: { borderStyle: 'dashed', backgroundColor: c.background },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
  column: { gap: tokens.space.md },
}));
