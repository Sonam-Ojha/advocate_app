import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { tokens } from '@/theme/tokens';

import { describeActivity } from './format';
import type { CaseActivity } from './types';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Timeline entries, newest first: the description is built in the UI
 * language from the activity type and its structured properties.
 */
export function TimelineEntries({ items, showVisibility = false }: { items: CaseActivity[]; showVisibility?: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <View style={styles.list} accessibilityLabel={t('practice.timeline.title')} testID="timeline">
      {items.map((item) => (
        <View key={item.uuid} style={styles.item}>
          <View style={[styles.dot, item.type === 'event' && styles.eventDot]} />
          <View style={styles.body}>
            <Text weight="semibold">{describeActivity(item, t, i18n.language)}</Text>
            {item.description ? <Text variant="small">{item.description}</Text> : null}
            <Text variant="caption">{[formatDateTime(item.occurred_at, i18n.language), item.actor?.name].filter(Boolean).join(' · ')}</Text>
            {showVisibility && item.client_visible === false ? <Badge label={t('practice.timeline.advocateOnly')} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  list: { gap: tokens.space.md, borderLeftWidth: 2, borderLeftColor: tokens.color.border, paddingLeft: tokens.space.md, marginLeft: tokens.space.xs },
  item: { flexDirection: 'row', gap: tokens.space.sm },
  dot: {
    position: 'absolute',
    left: -tokens.space.md - 6,
    top: 6,
    width: 10,
    height: 10,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.color.muted,
  },
  eventDot: { backgroundColor: tokens.color.primary },
  body: { flex: 1, gap: tokens.space.xxs },
}));
