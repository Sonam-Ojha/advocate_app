import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Notice } from '@/components/ui';
import { QueryState, Section } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { UsageMeter } from '../components';
import { USAGE_GROUPS } from '../format';
import { useUsage } from '../queries';

/**
 * Settings → Subscription → Usage (Phase 17 D3): for each plan limit, what is used, the limit and what remains, with
 * an accessible progress bar; "Unlimited" where there is no limit. Counts only (`GET /billing/usage`).
 */
export function UsageScreen() {
  const { t } = useTranslation();
  const wide = useDeviceLayout().columns > 1;
  const usage = useUsage();
  const data = usage.data;

  return (
    <Screen testID="usage-screen" subscriptionBanner={false} refreshing={usage.isRefetching} onRefresh={() => void usage.refetch()}>
      <Stack.Screen options={{ title: t('billing.usage.title') }} />
      <Text variant="small">{t('billing.usage.description')}</Text>
      <QueryState isPending={usage.isPending} isError={usage.isError} error={usage.error} retrying={usage.isFetching} skeleton="detail" onRetry={() => void usage.refetch()} />
      {data && !data.enforced ? <Notice message={t('billing.usage.notEnforced')} testID="usage-not-enforced" /> : null}
      {data ? (
        <View style={[styles.list, wide && styles.grid]} testID="usage-groups">
          {USAGE_GROUPS.map((group) => {
            const limits = group.limits.filter((limit) => data.usage[limit] !== undefined);
            if (limits.length === 0) return null;
            return (
              <View key={group.key} style={wide ? styles.half : undefined}>
                <Section title={t(`billing.usage.groups.${group.key}`)} testID={`usage-group-${group.key}`}>
                  <View style={styles.meters}>
                    {limits.map((limit) => {
                      const entry = data.usage[limit]!;
                      return <UsageMeter key={limit} limit={limit} used={entry.used} allowed={entry.limit} remaining={entry.remaining} />;
                    })}
                  </View>
                </Section>
              </View>
            );
          })}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { gap: tokens.space.md },
    grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
    half: { flexGrow: 1, flexBasis: '45%', minWidth: 0 },
    meters: { gap: tokens.space.md },
  }),
);
