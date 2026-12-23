import { Link, type Href } from 'expo-router';
import { Archive, ChevronLeft, ChevronRight, Eye, FilterX, Lock } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type PressableProps } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, type ButtonVariant, type Tone } from '@/components/ui';
import { LoadState, type SkeletonPreset } from '@/components/ui/States';
import { tokens } from '@/theme/tokens';

import type { CasePriority, CaseStatus, NoteVisibility, Pagination, PortalStatus } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/** Chips are 40 high; the slop makes the touch target 44 (layout.touchTarget). */
const CHIP_SLOP = { top: 2, bottom: 2, left: 0, right: 0 };

const STATUS_TONE: Record<CaseStatus, Tone> = { active: 'success', pending: 'warning', closed: 'neutral' };
const PRIORITY_TONE: Record<CasePriority, Tone> = { low: 'neutral', normal: 'primary', high: 'warning', urgent: 'danger' };
const PORTAL_TONE: Record<PortalStatus, Tone> = { none: 'neutral', invited: 'primary', expired: 'warning', linked: 'success' };

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status]} label={t(`practice.status.${status}`)} testID="case-status" />;
}

export function PriorityBadge({ priority }: { priority: CasePriority }) {
  const { t } = useTranslation();
  return <Badge tone={PRIORITY_TONE[priority]} label={t(`practice.priority.${priority}`)} />;
}

export function PortalBadge({ status }: { status: PortalStatus }) {
  const { t } = useTranslation();
  return <Badge tone={PORTAL_TONE[status]} label={t(`practice.portal.${status}`)} testID="portal-status" />;
}

export function ArchivedBadge() {
  const { t } = useTranslation();
  return <Badge tone="neutral" icon={Archive} label={t('practice.archivedBadge')} />;
}

export function VisibilityBadge({ visibility }: { visibility: NoteVisibility }) {
  const { t } = useTranslation();
  return visibility === 'client' ? (
    <Badge tone="accent" icon={Eye} label={t('practice.notes.visibleToClient')} />
  ) : (
    <Badge icon={Lock} label={t('practice.notes.private')} />
  );
}

/** Loading spinner or an error with retry for a query. */
/**
 * Loading / failure state of a screen's query (Phase 15): a skeleton shaped like the content, or
 * the state matching the server's answer (403 permission, 402 subscription, offline, not found,
 * anything else with Retry). Null when there is nothing to say.
 */
export function QueryState({
  isPending,
  isError,
  error,
  onRetry,
  retrying,
  skeleton = 'list',
}: {
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  onRetry: () => void;
  retrying?: boolean;
  skeleton?: SkeletonPreset;
}) {
  return <LoadState isPending={isPending} isError={isError} error={error} onRetry={onRetry} retrying={retrying} skeleton={skeleton} />;
}

/** Action of a "nothing matches" empty state: back to the unfiltered list. */
export function ClearFiltersButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return <Button title={t('ux.clearFilters')} variant="secondary" size="sm" icon={FilterX} onPress={onPress} testID="clear-filters" />;
}

/**
 * Row inside a list card that opens a detail screen. It builds its own
 * pressed style because `Link asChild` drops style functions on the web.
 */
export function LinkRow({ href, children, first, label, testID }: { href: Href; children: ReactNode; first?: boolean; label?: string; testID?: string }) {
  return (
    <Link href={href} asChild>
      <RowPressable first={first} accessibilityRole="link" accessibilityLabel={label} testID={testID}>
        <View style={styles.rowContent}>{children}</View>
        <ChevronRight size={18} color={c.muted} />
      </RowPressable>
    </Link>
  );
}

function RowPressable({ first, style: _linkStyle, ...props }: PressableProps & { first?: boolean }) {
  return <Pressable {...props} style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.rowPressed]} />;
}

/** "Showing 1–15 of 42" with previous / next (hidden when everything fits on one page). */
export function Pager({ pagination, onChange }: { pagination: Pagination; onChange: (page: number) => void }) {
  const { t } = useTranslation();
  const { page, last_page: last, per_page: perPage, total } = pagination;
  if (last <= 1) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);
  return (
    <View style={styles.pager} accessibilityLabel={t('ui.pagination.label')} testID="pager">
      <Text variant="small">{t('ui.pagination.summary', { from, to, total })}</Text>
      <View style={styles.pagerButtons}>
        <Button title={t('ui.pagination.previous')} variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onPress={() => onChange(page - 1)} />
        <Button title={t('ui.pagination.next')} variant="secondary" size="sm" iconRight={ChevronRight} disabled={page >= last} onPress={() => onChange(page + 1)} />
      </View>
    </View>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  /** Shown but not selectable (e.g. a Legal AI kind that is unavailable right now). */
  disabled?: boolean;
}

/**
 * Wrapping single-choice chips: list filters and short option lists in forms
 * (a radio group for screen readers). Long lists wrap onto more lines.
 */
export function ChoiceChips<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  error,
  scrollable = false,
  hideLabel = false,
  testID,
}: {
  label: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
  hint?: string;
  error?: string;
  /** One row that scrolls sideways instead of wrapping (list filters with many options). */
  scrollable?: boolean;
  /** The label is still read by screen readers (the group's name) but not shown. */
  hideLabel?: boolean;
  testID?: string;
}) {
  const Group = scrollable ? ScrollView : View;
  const groupProps = scrollable ? { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: [styles.chips, styles.chipsRow] } : { style: styles.chips };
  return (
    <View style={styles.field}>
      {hideLabel ? null : <Text variant="label">{label}</Text>}
      <Group {...groupProps} accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={`option:${option.value}`} // '' (any) and 'none' (e.g. no folder) can both be options
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, selected, disabled: Boolean(option.disabled) }}
              aria-checked={selected}
              disabled={option.disabled}
              onPress={() => onChange(option.value)}
              hitSlop={CHIP_SLOP}
              style={[styles.chip, selected && styles.chipSelected, option.disabled && styles.chipDisabled]}
            >
              <Text variant="label" weight={selected ? 'semibold' : 'medium'} style={{ color: selected ? c.primaryForeground : c.foreground }}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </Group>
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small">{hint}</Text>
      ) : null}
    </View>
  );
}

/** Label / value pairs; empty values are skipped. */
export function DetailRows({ items }: { items: { label: string; value: string | number | null | undefined }[] }) {
  const shown = items.filter((item) => item.value !== null && item.value !== undefined && item.value !== '');
  return (
    <View style={styles.details}>
      {shown.map((item) => (
        <View key={item.label} style={styles.detail}>
          <Text variant="caption">{item.label}</Text>
          <Text>{String(item.value)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Button that asks for confirmation inline before running a destructive or important action. */
export function ConfirmAction({
  label,
  question,
  confirmLabel,
  onConfirm,
  pending,
  variant = 'secondary',
  icon,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
  variant?: ButtonVariant;
  icon?: Parameters<typeof Button>[0]['icon'];
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button title={label} variant="secondary" size="sm" icon={icon} onPress={() => setAsking(true)} />;
  return (
    <View style={styles.confirm} accessibilityRole="alert">
      <Text variant="small" tone="default">
        {question}
      </Text>
      <View style={styles.pagerButtons}>
        <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={() => setAsking(false)} />
        <Button
          title={confirmLabel}
          variant={variant === 'secondary' ? 'primary' : variant}
          size="sm"
          loading={pending}
          testID="confirm-action"
          onPress={() => {
            setAsking(false);
            onConfirm();
          }}
        />
      </View>
    </View>
  );
}

/**
 * Section card with a heading, an optional description and an optional action beside the
 * heading (it moves under the heading when the text is large or the screen narrow).
 */
export function Section({
  title,
  description,
  action,
  children,
  testID,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <Card padding="lg" testID={testID}>
      <View style={styles.sectionTop}>
        <View style={styles.sectionHeader}>
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {description ? <Text variant="small">{description}</Text> : null}
        </View>
        {action}
      </View>
      {children}
    </Card>
  );
}

export const practiceStyles = themedStyles(() => StyleSheet.create({
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: tokens.space.sm },
  listCard: { paddingVertical: tokens.space.xs },
  // Title block of a detail screen: the record's name, badges and key facts on one solid card.
  hero: {
    gap: tokens.space.sm,
    padding: tokens.space.lg,
    borderRadius: tokens.radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.surface,
    boxShadow: tokens.shadow.card,
  },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm + 4 },
  multiline: { minHeight: tokens.layout.controlHeight * 2.5, textAlignVertical: 'top', paddingTop: tokens.space.sm + 2 },
}));

const styles = themedStyles(() => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm + 4,
    minHeight: tokens.layout.touchTarget + 12,
  },
  rowPressed: { backgroundColor: c.primarySoft },
  rowContent: { flex: 1, minWidth: 0, gap: tokens.space.xxs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  pager: { gap: tokens.space.sm, alignItems: 'flex-start' },
  pagerButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  field: { gap: tokens.space.xs + 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  chipsRow: { flexWrap: 'nowrap', paddingVertical: tokens.space.xxs, paddingHorizontal: tokens.space.xxs },
  chip: {
    minHeight: tokens.layout.touchTarget - 4,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingVertical: tokens.space.xs,
    paddingHorizontal: tokens.space.sm + 6,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
  chipDisabled: { opacity: 0.55 },
  details: { gap: tokens.space.sm + 4 },
  detail: { gap: tokens.space.xxs },
  confirm: { gap: tokens.space.sm, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, backgroundColor: c.warningSoft },
  sectionTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: tokens.space.sm },
  sectionHeader: { flexGrow: 1, flexBasis: 200, minWidth: 0, gap: tokens.space.xxs },
}));
