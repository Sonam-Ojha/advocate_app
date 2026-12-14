import { Link } from 'expo-router';
import { Clock, FlaskConical, Gavel, PenLine, ShieldCheck, TriangleAlert, Users, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, IconTile, Notice } from '@/components/ui';
import { tokens } from '@/theme/tokens';

import { courtLabel, describeItem, describePosition, formatAgo, formatClock, positionTone, sourceTone, statusTone } from './format';
import { courtRoutes } from './routes';
import type { BoardItem, BoardPosition, BoardRoom, CourtDataSource, CourtroomStatus, CourtroomUpdate } from './types';
import { themedStyles } from '@/theme/themedStyles';

const SOURCE_ICONS: Record<CourtDataSource, LucideIcon> = {
  official: ShieldCheck,
  sandbox: FlaskConical,
  manual: PenLine,
  community: Users,
};

/** Where a record came from. Always shown, so official court data is never mixed up with what people typed. */
export function SourceBadge({ source, providerLabel }: { source: CourtDataSource; providerLabel?: string | null }) {
  const { t } = useTranslation();
  const label = t(`courts.source.${source}`) + (source === 'official' && providerLabel ? ` · ${providerLabel}` : '');
  return <Badge tone={sourceTone[source]} icon={SOURCE_ICONS[source]} label={label} testID={`source-${source}`} />;
}

/** What each source label means: shown on the board and on a case's court record. */
export function SourceLegend() {
  const { t } = useTranslation();
  return (
    <Card padding="md" testID="source-legend">
      <Text variant="label" weight="semibold">
        {t('courts.legend.title')}
      </Text>
      {(['community', 'manual', 'official'] as const).map((source) => (
        <View key={source} style={styles.legendRow}>
          <SourceBadge source={source} />
          <Text variant="small">{t(`courts.legend.${source}`)}</Text>
        </View>
      ))}
    </Card>
  );
}

export function RoomStatusBadge({ status }: { status: CourtroomStatus }) {
  const { t } = useTranslation();
  return <Badge tone={statusTone[status]} label={t(`courts.roomStatus.${status}`)} />;
}

export function PositionBadge({ state, ahead }: { state: BoardPosition; ahead: number | null }) {
  const { t } = useTranslation();
  return <Badge tone={positionTone[state]} label={describePosition(state, ahead, t)} testID="board-position" />;
}

/** "Updated 10:42 am · 5 min ago", who reported it and the source badge; flags a report that may be out of date. */
export function UpdateMeta({ update }: { update: CourtroomUpdate }) {
  const { t, i18n } = useTranslation();
  return (
    <View style={styles.meta}>
      <View style={styles.wrap}>
        <Clock size={14} color={tokens.color.muted} />
        <Text variant="small">{t('courts.board.updatedAt', { time: formatClock(update.reported_at, i18n.language), ago: formatAgo(update.reported_at, t) })}</Text>
      </View>
      <View style={styles.wrap}>
        <SourceBadge source={update.source} providerLabel={update.provider_label} />
        {update.reported_by ? <Text variant="small">{t('courts.board.reportedBy', { name: update.reported_by.name })}</Text> : null}
      </View>
      {update.stale ? (
        <View style={styles.wrap}>
          <TriangleAlert size={14} color={tokens.color.warningStrong} />
          <Text variant="small" style={{ color: tokens.color.warningStrong }} testID="update-stale">
            {t('courts.board.stale')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The room's current state in large type: "Item 12", "On a break", "No update for this room today". */
export function RoomNow({ update }: { update: CourtroomUpdate | null }) {
  const { t } = useTranslation();
  if (!update) return <Text variant="small">{t('courts.board.noUpdate')}</Text>;
  const item = describeItem(update, t);
  return (
    <View style={styles.meta}>
      <View style={styles.wrap}>
        <Text variant="title" testID="room-current">
          {item || t(`courts.roomStatus.${update.status}`)}
        </Text>
        {item ? <RoomStatusBadge status={update.status} /> : null}
      </View>
      {update.note ? <Text>{update.note}</Text> : null}
      <UpdateMeta update={update} />
    </View>
  );
}

/** The reader's own matters in a room today, each with how far the room is from it. */
export function MyItems({ items }: { items: BoardItem[] }) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  return (
    <View style={styles.mine} testID="my-items">
      <Text variant="caption" tone="primary" weight="semibold">
        {t('courts.board.myMatters')}
      </Text>
      {items.map((item) => (
        <View key={item.uuid} style={styles.mineRow}>
          <Link href={courtRoutes.caseCourt(item.case.uuid)} asChild>
            <Text weight="medium" accessibilityRole="link" style={styles.flex}>
              {t('courts.board.item', { number: item.item_number })} · {item.case.title}
            </Text>
          </Link>
          <PositionBadge state={item.state} ahead={item.ahead} />
        </View>
      ))}
    </View>
  );
}

/** One court room on the board. */
export function RoomCard({ room }: { room: BoardRoom }) {
  const { t } = useTranslation();
  return (
    <Card padding="md" testID="room-card">
      <View style={styles.header}>
        <IconTile icon={Gavel} tone="primary" />
        <View style={styles.flex}>
          <Text variant="heading" accessibilityRole="header">
            {room.name}
          </Text>
          <Text variant="small">{[courtLabel(room.court), room.judge_name].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      <RoomNow update={room.current} />
      <MyItems items={room.my_items} />
      <Link href={courtRoutes.room(room.uuid)} asChild>
        <Button title={t('courts.board.openRoom')} variant="secondary" size="sm" testID={`open-room-${room.uuid}`} />
      </Link>
    </Card>
  );
}

/** Blocked / approval needed: why the reader cannot report. */
export function ReportingNotice({ state }: { state: 'blocked' | 'approval_required' }) {
  const { t } = useTranslation();
  return <Notice tone={state === 'blocked' ? 'danger' : 'info'} title={t('courts.report.title')} message={t(`courts.report.${state}`)} testID="reporting-notice" />;
}

export const courtStyles = themedStyles(() => StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: tokens.space.sm },
  row: { gap: tokens.space.xs, paddingVertical: tokens.space.sm + 2 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  form: { gap: tokens.space.md - 4, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, borderWidth: 1, borderColor: tokens.color.border },
}));

const styles = themedStyles(() => StyleSheet.create({
  wrap: courtStyles.wrap,
  flex: courtStyles.flex,
  meta: { gap: tokens.space.xs + 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  legendRow: { gap: tokens.space.xs },
  mine: { gap: tokens.space.sm, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, backgroundColor: tokens.color.primarySoft },
  mineRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm },
}));
