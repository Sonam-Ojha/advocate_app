import { Link } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import type { ChambersWidgetData } from '@/features/dashboard/types';
import { LinkRow } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { InvitationOffer, RoleBadge, StatGrid, WorkloadList } from './components';
import { chamberRoutes } from './routes';
import { themedStyles } from '@/theme/themedStyles';

/** "Chambers" (Settings → Chambers) under the widget title. */
export function ManageChambersLink() {
  const { t } = useTranslation();
  return (
    <Link href={chamberRoutes.home} asChild>
      <Button title={t('dashboard.widgets.chambers.manage')} variant="ghost" size="sm" iconRight={ArrowRight} style={styles.alignStart} testID="manage-chambers" />
    </Link>
  );
}

/** Dashboard `chambers` widget body: invitations to answer, memberships, the current chamber's top workload. */
export function AdvocateChambers({ data }: { data: ChambersWidgetData }) {
  const { t } = useTranslation();
  const nothing = data.invitations.length === 0 && data.memberships.length === 0 && !data.current;
  return (
    <View style={styles.body}>
      {nothing ? <Text variant="small">{t('dashboard.widgets.chambers.empty')}</Text> : null}

      {data.invitations.length > 0 ? (
        <View style={styles.block} testID="widget-chamber-invitations">
          <Text variant="label" weight="semibold">
            {t('dashboard.widgets.chambers.invitations', { count: data.invitations.length })}
          </Text>
          {data.invitations.map((invitation) => (
            <InvitationOffer key={invitation.uuid} invitation={invitation} />
          ))}
        </View>
      ) : null}

      {data.current ? (
        <View style={styles.block} testID="widget-chamber-current">
          <Text variant="label" weight="semibold">
            {data.current.name}
          </Text>
          <StatGrid
            items={[
              { key: 'current-members', label: t('chambers.totals.members'), value: data.current.members },
              { key: 'current-pending', label: t('chambers.totals.pending_invitations'), value: data.current.pending_invitations },
            ]}
          />
          <Text variant="caption">{t('dashboard.widgets.chambers.topWorkload')}</Text>
          <WorkloadList chamberUuid={data.current.uuid} items={data.current.workload} />
        </View>
      ) : null}

      {data.memberships.length > 0 ? (
        <View style={styles.block}>
          <Text variant="label" weight="semibold">
            {t('dashboard.widgets.chambers.memberships')}
          </Text>
          <Card padding="none" style={styles.list}>
            {data.memberships.map((chamber, index) => (
              <LinkRow key={chamber.uuid} href={chamberRoutes.chamber(chamber.uuid)} first={index === 0} label={chamber.name} testID={`membership-${chamber.uuid}`}>
                <Text weight="semibold">{chamber.name}</Text>
                <RoleBadge role={chamber.role} />
              </LinkRow>
            ))}
          </Card>
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  body: { gap: tokens.space.md },
  block: { gap: tokens.space.sm },
  list: { paddingVertical: tokens.space.xs },
  alignStart: { alignSelf: 'flex-start' },
}));
