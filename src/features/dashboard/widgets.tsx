import { Link, type Href } from 'expo-router';
import {
  CalendarPlus,
  Clock,
  FolderPlus,
  ListPlus,
  Sparkles,
  Upload,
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
import { Pressable, StyleSheet, View, type PressableProps, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Text } from '@/components/Text';
import { Badge, Card, IconTile, SkeletonDashboard, type Tone } from '@/components/ui';
import { ErrorState, loadErrorKind, serverMessage } from '@/components/ui/States';
import { tokens } from '@/theme/tokens';

import type { QuickAction, QuickActionKey, Widget } from './types';
import { softTone } from '@/components/ui/tones';
import { themedStyles } from '@/theme/themedStyles';

import { solidTone } from './StatTiles';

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

/** Colour of each quick link (soft tile, strong icon box). */
const ACTION_TONES: Partial<Record<QuickActionKey, Tone>> = {
  new_case: 'primary',
  add_client: 'success',
  schedule_hearing: 'warning',
  add_task: 'accent',
  upload_document: 'danger',
  ask_legal_ai: 'primary',
  record_income: 'success',
  record_expense: 'danger',
  record_payment: 'success',
  create_reminder: 'warning',
  add_case_note: 'accent',
  new_message: 'primary',
  edit_profile: 'accent',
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
  // flexBasis + flexGrow so exactly `perRow` tiles share a row whatever the gap (a fixed % width plus the gap overflowed).
  const width: ViewStyle = { flexBasis: perRow === 3 ? '28%' : '40%', flexGrow: 1 };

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
          const tone = ACTION_TONES[action.key] ?? 'primary';
          if (action.available && handler) {
            return (
              <LinkTile key={action.key} accessibilityRole="button" accessibilityLabel={label} width={width} tone={tone} onPress={handler} testID={`action-${action.key}`}>
                <ActionIcon icon={Icon} tone={tone} />
                <Text variant="label" weight="semibold">{label}</Text>
              </LinkTile>
            );
          }
          if (action.available && href) {
            return (
              <Link key={action.key} href={href} asChild>
                <LinkTile accessibilityRole="link" accessibilityLabel={label} width={width} tone={tone} testID={`action-${action.key}`}>
                  <ActionIcon icon={Icon} tone={tone} />
                  <Text variant="label" weight="semibold">{label}</Text>
                </LinkTile>
              </Link>
            );
          }
          return (
            <View
              key={action.key}
              style={[styles.tile, styles.tileDisabled, width]}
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
function LinkTile({ width, tone, style: _linkStyle, ...props }: PressableProps & { width: ViewStyle; tone: Tone }) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [styles.tile, styles.tileColour, width, { backgroundColor: softTone[tone].background }, pressed && styles.tilePressed]}
    />
  );
}

/** White icon on the tone's strong colour. */
function ActionIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  return (
    <View style={[styles.actionIcon, { backgroundColor: solidTone(tone) }]}>
      <Icon size={18} color={c.surface} />
    </View>
  );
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
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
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
  tilePressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  tileColour: { borderWidth: 0, borderRadius: 16, boxShadow: tokens.shadow.card },
  actionIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileDisabled: { borderStyle: 'dashed', backgroundColor: c.background },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
  column: { gap: tokens.space.md },
}));
