import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { tokens } from '@/theme/tokens';

import { PositionBadge, SourceBadge, courtStyles as s } from './components';
import { describeItem, roomLabel } from './format';
import { courtRoutes } from './routes';
import type { CourtTrackerWidgetData } from './types';
import { themedStyles } from '@/theme/themedStyles';

/** Dashboard "Live court tracker": the practice's matters listed today against the live court room board. */
export function CourtTrackerWidget({ data }: { data: CourtTrackerWidgetData }) {
  const { t } = useTranslation();
  return (
    <View style={s.gap} testID="court-widget">
      <View style={styles.figures}>
        <View style={s.flex}>
          <Text variant="caption">{t('courts.widget.listedToday')}</Text>
          <Text variant="title" testID="court-listed-today">
            {data.listed_today}
          </Text>
        </View>
        <View style={s.flex}>
          <Text variant="caption">{t('courts.widget.roomsReporting')}</Text>
          <Text variant="title">{data.rooms_reporting_today}</Text>
        </View>
      </View>
      {data.items.length === 0 ? <Text variant="small">{t('courts.widget.empty')}</Text> : null}
      {data.items.map((item, index) => {
        const at = item.current ? describeItem(item.current, t) : '';
        return (
          <View key={item.uuid} style={[s.row, index > 0 && s.divider]} testID="court-widget-item">
            <Link href={courtRoutes.room(item.courtroom.uuid)} asChild>
              <Text weight="medium" accessibilityRole="link">
                {t('courts.board.item', { number: item.item_number })} · {item.case.title}
              </Text>
            </Link>
            <Text variant="small">{[roomLabel(item.courtroom), at ? t('courts.widget.roomAt', { item: at }) : null].filter(Boolean).join(' · ')}</Text>
            <View style={s.wrap}>
              {item.current ? <SourceBadge source={item.current.source} providerLabel={item.current.provider_label} /> : null}
              <PositionBadge state={item.state ?? 'unknown'} ahead={item.ahead ?? null} />
            </View>
          </View>
        );
      })}
      <Text variant="small">{t('courts.widget.source')}</Text>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  figures: { flexDirection: 'row', gap: tokens.space.md },
}));
