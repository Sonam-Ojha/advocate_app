import { CircleCheck, CircleMinus, CircleX, Database, HardDrive, Server, Zap, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { env } from '@/config/env';
import { useHealth } from '@/features/system/queries';
import type { HealthStatus } from '@/lib/api/types';
import { tokens } from '@/theme/tokens';

import { Text } from './Text';
import { Badge, Card, Notice, type Tone } from './ui';
import { themedStyles } from '@/theme/themedStyles';

const CHECKS: Record<string, { labelKey: string; icon: LucideIcon }> = {
  database: { labelKey: 'system.database', icon: Database },
  cache: { labelKey: 'system.cache', icon: HardDrive },
  redis: { labelKey: 'system.redis', icon: Zap },
};

const STATUS: Record<HealthStatus, { key: string; tone: Tone; icon: LucideIcon }> = {
  ok: { key: 'system.ok', tone: 'success', icon: CircleCheck },
  not_configured: { key: 'system.notConfigured', tone: 'neutral', icon: CircleMinus },
  error: { key: 'system.error', tone: 'danger', icon: CircleX },
};

/** Live connectivity report from GET /api/v1/health. */
export function SystemStatus() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useHealth();

  return (
    <Card>
      <View style={styles.header}>
        <Text variant="heading" accessibilityRole="header">
          {t('system.heading')}
        </Text>
        {data ? <Badge tone="primary" label={t('system.apiVersion', { version: data.version })} /> : null}
      </View>
      {isPending ? (
        <View style={styles.row}>
          <ActivityIndicator color={tokens.color.primary} />
          <Text variant="small">{t('system.checking')}</Text>
        </View>
      ) : isError || !data ? (
        <Notice tone="danger" message={t('system.unreachable', { url: env.apiBaseUrl })} testID="status-unreachable" />
      ) : (
        <View>
          <Row icon={Server} label={t('system.api')} status="ok" testID="status-api" />
          {Object.entries(data.checks).map(([name, check]) => (
            <Row
              key={name}
              icon={CHECKS[name]?.icon ?? Server}
              label={CHECKS[name] ? t(CHECKS[name].labelKey) : name}
              status={check.status}
              testID={`status-${name}`}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

function Row({ icon: Icon, label, status, testID }: { icon: LucideIcon; label: string; status: HealthStatus; testID: string }) {
  const { t } = useTranslation();
  const info = STATUS[status] ?? STATUS.error;
  return (
    <View style={[styles.row, styles.divider]}>
      <View style={styles.label}>
        <Icon size={18} color={tokens.color.muted} />
        <Text weight="medium">{label}</Text>
      </View>
      <Badge tone={info.tone} icon={info.icon} label={t(info.key)} testID={testID} style={styles.centered} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm, flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm, minHeight: 44 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
  centered: { alignSelf: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
}));
