/**
 * Widget renderers added in Phase 15 (D3). Every figure comes from the existing dashboard payload
 * (and `widgets.messages`); nothing is computed that the server did not send.
 */
import { Link } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, DonutChart } from '@/components/ui';
import { billingRoutes } from '@/features/billing/routes';
import type { DashboardWidgetPreference } from '@/features/preferences/types';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { ClientCaseStatus } from './PracticeWidgets';
import type { CaseStatusWidgetData } from './types';
import { DashboardWidget } from './widgets';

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
      alignStart: { alignSelf: 'flex-start' },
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
