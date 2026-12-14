import { Link, useRouter } from 'expo-router';
import { Gavel, ListOrdered } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, EmptyState, Notice } from '@/components/ui';
import { ChoiceChips, QueryState, Section } from '@/features/practice/components';
import { formatDate, relativeDay, todayIso } from '@/features/practice/format';
import { addDays } from '@/lib/dates';

import { PositionBadge, RoomCard, SourceBadge, SourceLegend, courtStyles as s } from '../components';
import { CourtroomPicker, type PickedRoom } from '../CourtroomPicker';
import { describeItem, roomLabel } from '../format';
import { useBoard, useCauseList, useCourtStatus } from '../queries';
import { courtRoutes } from '../routes';
import type { CauseListItem } from '../types';

type Part = 'board' | 'list' | 'courts';

/**
 * Advocate "Hearings" tab, third section: the court tracker. Live board (what each court room is doing now,
 * reported by advocates in the room), my cause list (where my matters are listed) and the shared court list.
 */
export function CourtView() {
  const { t } = useTranslation();
  const [part, setPart] = useState<Part>('board');

  return (
    <View style={s.gap} testID="court-view">
      <ChoiceChips<Part>
        label={t('courts.tabsLabel')}
        value={part}
        onChange={setPart}
        testID="court-parts"
        options={[
          { value: 'board', label: t('courts.tabs.board') },
          { value: 'list', label: t('courts.tabs.list') },
          { value: 'courts', label: t('courts.tabs.courts') },
        ]}
      />
      {part === 'board' ? <BoardPart /> : null}
      {part === 'list' ? <CauseListPart /> : null}
      {part === 'courts' ? <CourtsPart /> : null}
    </View>
  );
}

function BoardPart() {
  const { t, i18n } = useTranslation();
  const board = useBoard();
  const status = useCourtStatus();
  const data = board.data;

  return (
    <>
      {status.data && !status.data.provider ? <Notice tone="info" message={t('courts.board.noOfficialFeed')} testID="no-official-feed" /> : null}
      <QueryState isPending={board.isPending} isError={board.isError} error={board.error} retrying={board.isFetching} onRetry={() => void board.refetch()} />
      {data ? (
        <>
          <Text variant="small">
            {t('courts.board.date', { date: formatDate(data.date, i18n.language) })} · {t('courts.board.autoRefresh')}
          </Text>
          {data.rooms.length === 0 ? (
            <Card>
              <EmptyState icon={Gavel} title={t('courts.board.emptyTitle')} description={t('courts.board.empty')} />
            </Card>
          ) : (
            data.rooms.map((room) => <RoomCard key={room.uuid} room={room} />)
          )}
        </>
      ) : null}
      <SourceLegend />
    </>
  );
}

function CauseListPart() {
  const { t, i18n } = useTranslation();
  const today = todayIso();
  const query = useCauseList(today, addDays(today, 30));
  const data = query.data;
  const days = new Map<string, CauseListItem[]>();
  for (const item of data?.items ?? []) days.set(item.list_date, [...(days.get(item.list_date) ?? []), item]);

  return (
    <>
      <Notice tone="info" message={t('courts.causeList.intro')} />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      {data && data.items.length === 0 ? (
        <Card>
          <EmptyState icon={ListOrdered} title={t('courts.causeList.emptyTitle')} description={t('courts.causeList.empty')} />
        </Card>
      ) : null}
      {[...days.entries()].map(([date, items]) => (
        <Section key={date} title={`${formatDate(date, i18n.language)} · ${relativeDay(date, t)}`} testID={`cause-day-${date}`}>
          {items.map((item, index) => (
            <View key={item.uuid} style={[s.row, index > 0 && s.divider]} testID="cause-item">
              <Link href={courtRoutes.caseCourt(item.case.uuid)} asChild>
                <Text weight="medium" accessibilityRole="link">
                  {t('courts.board.item', { number: item.item_number })} · {[item.case.title, item.case.case_number].filter(Boolean).join(' · ')}
                </Text>
              </Link>
              <Link href={courtRoutes.room(item.courtroom.uuid)} asChild>
                <Text variant="small" tone="primary" accessibilityRole="link">
                  {roomLabel(item.courtroom)}
                </Text>
              </Link>
              {item.current && describeItem(item.current, t) ? <Text variant="small">{t('courts.widget.roomAt', { item: describeItem(item.current, t) })}</Text> : null}
              {item.notes ? <Text variant="small">{item.notes}</Text> : null}
              <View style={s.wrap}>
                <SourceBadge source={item.source} providerLabel={item.provider_label} />
                {item.state ? <PositionBadge state={item.state} ahead={item.ahead ?? null} /> : null}
              </View>
            </View>
          ))}
        </Section>
      ))}
    </>
  );
}

/** Find a court room on the shared list (or add it) and open its board. */
function CourtsPart() {
  const { t } = useTranslation();
  const router = useRouter();
  const [room, setRoom] = useState<PickedRoom | null>(null);

  return (
    <Section title={t('courts.tabs.courts')} description={t('courts.directory.intro')} testID="court-directory">
      <CourtroomPicker onChange={setRoom} />
      <Button title={t('courts.board.openRoom')} icon={Gavel} disabled={!room} testID="open-picked-room" onPress={() => (room ? router.push(courtRoutes.room(room.uuid)) : undefined)} />
    </Section>
  );
}
