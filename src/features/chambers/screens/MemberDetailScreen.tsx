import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { History } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Avatar, Badge, Button, Card, EmptyState, Notice } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { DetailRows, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { formatDate } from '@/features/practice/format';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { RoleBadge, StatGrid } from '../components';
import { describeMemberActivity, permissionLabel } from '../format';
import { MemberManager } from '../MemberManager';
import { useChamber, useChamberDashboard, useChamberMembers, useChamberRoles, useMemberActivity } from '../queries';
import { chamberRoutes } from '../routes';
import type { Chamber, Member } from '../types';
import { themedStyles } from '@/theme/themedStyles';

/** One member of a chamber (/advocate/settings/chambers/:uuid/members/:user): role, permissions, workload, activity. */
export function MemberDetailScreen() {
  const { uuid = '', user = '' } = useLocalSearchParams<{ uuid: string; user: string }>();
  const { t } = useTranslation();
  const chamber = useChamber(uuid);
  const members = useChamberMembers(uuid);
  const member = members.data?.items.find((m) => m.uuid === user);

  if (!chamber.data || !members.data) {
    const failed = chamber.isError ? chamber : members;
    return (
      <Screen>
        <Stack.Screen options={{ title: t('chambers.member.title') }} />
        <QueryState isPending={!failed.isError} isError={failed.isError} error={failed.error} skeleton="detail" onRetry={() => void failed.refetch()} />
      </Screen>
    );
  }
  if (!member) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('chambers.member.title') }} />
        <Notice tone="warning" message={t('chambers.member.notFound')} testID="member-not-found" />
      </Screen>
    );
  }
  return <MemberDetail chamber={chamber.data.chamber} member={member} members={members.data.items} />;
}

function MemberDetail({ chamber, member, members }: { chamber: Chamber; member: Member; members: Member[] }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const layout = useDeviceLayout();
  const statistics = chamber.permissions.includes('chamber.statistics');
  const canManage = chamber.permissions.includes('members.manage') && !member.is_owner && !member.me;
  const dashboard = useChamberDashboard(chamber.uuid, statistics);
  const roles = useChamberRoles(chamber.uuid);
  const workload = dashboard.data?.members.find((row) => row.user.uuid === member.uuid);
  const wide = layout.columns > 1;

  const profile = (
    <>
      <Section title={t('chambers.member.profile')}>
        <DetailRows
          items={[
            { label: t('chambers.fields.email'), value: member.email },
            { label: t('chambers.fields.phone'), value: member.phone },
            { label: t('chambers.member.joined'), value: formatDate(member.joined_at, i18n.language) },
          ]}
        />
      </Section>
      <Section
        title={t('chambers.member.permissions')}
        description={member.custom_permissions ? t('chambers.members.customHint') : t('chambers.member.fromRole')}
        testID="member-permissions"
      >
        {member.permissions.length === 0 ? <Text variant="small">{t('chambers.member.noPermissions')}</Text> : null}
        <View style={s.wrapRow}>
          {member.permissions.map((permission) => (
            <Badge key={permission} tone="primary" label={permissionLabel(permission, t)} />
          ))}
        </View>
      </Section>
      {canManage ? (
        <Section title={t('chambers.members.manage')} testID="member-manage">
          <MemberManager
            key={`${member.role}-${member.permissions.join()}`}
            chamberUuid={chamber.uuid}
            member={member}
            members={members}
            permissions={roles.data?.permissions}
            onRemoved={() => router.replace(chamberRoutes.chamber(chamber.uuid, 'members'))}
          />
        </Section>
      ) : null}
    </>
  );

  const work = (
    <>
      {statistics ? (
        <Section title={t('chambers.member.workload')} testID="member-workload">
          <QueryState isPending={dashboard.isPending} isError={dashboard.isError} error={dashboard.error} retrying={dashboard.isFetching} skeleton="detail" onRetry={() => void dashboard.refetch()} />
          {dashboard.data && !workload ? <Text variant="small">{t('chambers.workload.empty')}</Text> : null}
          {workload ? (
            <>
              <StatGrid
                items={[
                  { key: 'active_cases', label: t('chambers.totals.active_cases'), value: workload.active_cases },
                  { key: 'hearings_next_7_days', label: t('chambers.member.hearingsNext7'), value: workload.hearings_next_7_days },
                  { key: 'overdue_hearings', label: t('chambers.totals.overdue_hearings'), value: workload.overdue_hearings, danger: true },
                  { key: 'open_tasks', label: t('chambers.totals.open_tasks'), value: workload.open_tasks },
                  { key: 'overdue_tasks', label: t('chambers.totals.overdue_tasks'), value: workload.overdue_tasks, danger: true },
                  { key: 'documents_30_days', label: t('chambers.member.documents30'), value: workload.documents_30_days },
                ]}
              />
              <Text variant="caption">
                {workload.last_activity_at
                  ? t('chambers.workload.lastActivity', { date: formatDateTime(workload.last_activity_at, i18n.language) })
                  : t('chambers.workload.noActivity')}
              </Text>
            </>
          ) : null}
        </Section>
      ) : null}
      {statistics || member.me ? <ActivitySection chamberUuid={chamber.uuid} member={member} /> : null}
    </>
  );

  return (
    <Screen testID="member-detail">
      <Stack.Screen options={{ title: member.name }} />
      <View style={[s.hero, s.heroRow]}>
        <Avatar name={member.name} size={48} />
        <View style={[s.flex, s.gap]}>
          <Text variant="title" accessibilityRole="header">
            {member.me ? t('chambers.members.you', { name: member.name }) : member.name}
          </Text>
          <View style={s.wrapRow}>
            <RoleBadge role={member.role} testID="member-role-badge" />
            {member.custom_permissions ? <Badge tone="accent" label={t('chambers.members.customBadge')} /> : null}
          </View>
          <Text variant="caption">{chamber.name}</Text>
        </View>
      </View>
      {wide ? (
        <View style={styles.row}>
          <View style={styles.half}>{profile}</View>
          <View style={styles.half}>{work}</View>
        </View>
      ) : (
        <>
          {profile}
          {work}
        </>
      )}
    </Screen>
  );
}

/** Newest first, 30 at a time; "Load more" asks for the entries before the last one shown. */
function ActivitySection({ chamberUuid, member }: { chamberUuid: string; member: Member }) {
  const { t, i18n } = useTranslation();
  const query = useMemberActivity(chamberUuid, member.uuid);
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Section title={t('chambers.member.activity')} description={t('chambers.member.activityHint')} testID="member-activity">
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {query.data && items.length === 0 ? <EmptyState icon={History} title={t('chambers.member.noActivity')} /> : null}
      {items.length > 0 ? (
        <Card padding="none" style={styles.list}>
          {items.map((item, index) => (
            <View key={`${item.source}-${item.type}-${item.created_at}-${index}`} style={[styles.entry, index > 0 && styles.divider]}>
              <Text weight="medium">{describeMemberActivity(item, t, i18n.language)}</Text>
              <Text variant="caption">
                {[
                  t(`chambers.member.source.${item.source}`),
                  item.case?.title ?? item.document?.title ?? null,
                  formatDateTime(item.created_at, i18n.language),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
      {query.hasNextPage ? (
        <Button
          title={t('chambers.member.loadMore')}
          variant="secondary"
          size="sm"
          loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
          testID="load-more-activity"
        />
      ) : null}
    </Section>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.md },
  half: { flex: 1, gap: tokens.space.md },
  list: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.xs },
  entry: { gap: tokens.space.xxs, paddingVertical: tokens.space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.color.border },
}));
