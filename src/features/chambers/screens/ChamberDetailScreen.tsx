import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { ArrowRightLeft, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, SegmentedControl } from '@/components/ui';
import { QueryState, practiceStyles as s } from '@/features/practice/components';

import { AuditSection, InvitationsSection, MembersSection, OverviewSection, RolesSection } from '../ChamberSections';
import { RoleBadge } from '../components';
import { useChamber, useCurrentPractice, useSwitchPractice } from '../queries';
import { CHAMBER_TABS, chamberRoutes, type ChamberTab } from '../routes';
import type { Chamber } from '../types';

/** Sections the caller may open: invitations need `members.invite`, the audit log `audit.view`. */
export function chamberTabs(chamber: Chamber): ChamberTab[] {
  return CHAMBER_TABS.filter((tab) => {
    if (tab === 'invitations') return chamber.permissions.includes('members.invite');
    if (tab === 'audit') return chamber.permissions.includes('audit.view');
    return true;
  });
}

/** One chamber (/advocate/settings/chambers/:uuid[?tab=]): overview, members, invitations, roles, audit log. */
export function ChamberDetailScreen() {
  const { uuid = '', tab: initialTab } = useLocalSearchParams<{ uuid: string; tab?: string }>();
  const { t } = useTranslation();
  const query = useChamber(uuid);
  const current = useCurrentPractice();
  const switchPractice = useSwitchPractice();
  const [picked, setPicked] = useState<ChamberTab | null>(CHAMBER_TABS.includes(initialTab as ChamberTab) ? (initialTab as ChamberTab) : null);
  const chamber = query.data?.chamber;

  if (!chamber) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('chambers.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const tabs = chamberTabs(chamber);
  const tab: ChamberTab = picked && tabs.includes(picked) ? picked : 'overview';
  const isCurrent = current.practice?.uuid === chamber.uuid;

  return (
    <Screen testID="chamber-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: chamber.name }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {chamber.name}
        </Text>
        <View style={s.wrapRow}>
          <RoleBadge role={chamber.role} testID="my-chamber-role" />
          {isCurrent ? <Badge tone="success" label={t('chambers.home.current')} /> : null}
          <Text variant="caption">{t('chambers.home.members', { count: chamber.counts.members })}</Text>
        </View>
        {[chamber.court, chamber.city].some(Boolean) ? <Text variant="small">{[chamber.court, chamber.city].filter(Boolean).join(', ')}</Text> : null}
      </View>

      <View style={s.wrapRow}>
        {!isCurrent ? (
          <Button title={t('chambers.detail.workHere')} size="sm" icon={ArrowRightLeft} onPress={() => switchPractice(chamber.uuid)} testID="work-in-chamber" />
        ) : null}
        {chamber.permissions.includes('members.manage') ? (
          <Link href={chamberRoutes.editChamber(chamber.uuid)} asChild>
            <Button title={t('chambers.detail.edit')} size="sm" variant="secondary" icon={Pencil} testID="edit-chamber" />
          </Link>
        ) : null}
      </View>

      <SegmentedControl<ChamberTab>
        label={t('chambers.detail.sections')}
        value={tab}
        onChange={setPicked}
        testID="chamber-tabs"
        scrollable
        options={tabs.map((value) => ({
          value,
          label: value === 'members' ? `${t('chambers.tabs.members')} (${chamber.counts.members})` : t(`chambers.tabs.${value}`),
        }))}
      />

      {tab === 'overview' ? <OverviewSection chamber={chamber} /> : null}
      {tab === 'members' ? <MembersSection chamber={chamber} /> : null}
      {tab === 'invitations' ? <InvitationsSection chamber={chamber} /> : null}
      {tab === 'roles' ? <RolesSection chamber={chamber} /> : null}
      {tab === 'audit' ? <AuditSection chamber={chamber} /> : null}
    </Screen>
  );
}
