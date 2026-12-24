import { CalendarClock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { useCurrentPractice } from '@/features/chambers/queries';
import { QuickOutcomeSheet } from '@/features/hearings/QuickOutcome';
import { useOverdueHearings } from '@/features/hearings/queries';
import { hearingRoutes } from '@/features/hearings/routes';
import type { Hearing } from '@/features/hearings/types';
import { relativeDay } from '@/features/practice/format';
import { formatDay } from '@/lib/dates';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ViewAll } from './PracticeWidgets';
import { DashboardWidget } from './widgets';

/**
 * Advocate dashboard (2026-12-24): past hearings with no outcome yet, each one tap from "what happened and the next
 * date". Shown only when there is something to add and the person may manage hearings.
 */
export function PendingOutcomes() {
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const allowed = can('hearings.manage');
  const query = useOverdueHearings(allowed);
  const [open, setOpen] = useState<Hearing | null>(null);
  const items = query.data?.items ?? [];
  if (!allowed || items.length === 0) return null;
  const total = query.data?.pagination.total ?? items.length;

  return (
    <DashboardWidget
      icon={CalendarClock}
      tone="warning"
      title={t('hearings.pending.title', { count: total })}
      action={total > items.length ? <ViewAll href={hearingRoutes.home()} /> : undefined}
      testID="pending-outcomes"
    >
      <View style={styles.list}>
        {items.map((hearing, index) => (
          <View key={hearing.uuid} style={[styles.row, index > 0 && styles.divider]} testID={`pending-${hearing.uuid}`}>
            <View style={styles.text}>
              <Text weight="semibold" numberOfLines={1}>
                {hearing.case?.title ?? ''}
              </Text>
              <Text variant="caption" numberOfLines={1}>
                {[formatDay(hearing.hearing_date, i18n.language, { day: 'numeric', month: 'short' }), relativeDay(hearing.hearing_date, t), hearing.court_name].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Button title={t('hearings.pending.add')} size="sm" onPress={() => setOpen(hearing)} testID={`pending-add-${hearing.uuid}`} />
          </View>
        ))}
      </View>
      {open ? <QuickOutcomeSheet hearing={open} onClose={() => setOpen(null)} /> : null}
    </DashboardWidget>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { gap: 0 },
    row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.sm },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
    text: { flex: 1, minWidth: 0, gap: 2 },
  }),
);
