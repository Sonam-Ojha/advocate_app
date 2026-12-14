/**
 * Group screens (Phase 14, advocates): new group, discover public groups, my group invitations
 * and a group's public page (join or ask to join).
 */
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Check, Compass, MailPlus, SearchX, UsersRound, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, TextField } from '@/components/ui';
import { useCurrentPractice } from '@/features/chambers/queries';
import { ToggleRow } from '@/features/finance/components';
import { ChoiceChips, Pager, QueryState, practiceStyles } from '@/features/practice/components';
import { useDebouncedValue, usePage } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { Initials } from '../components';
import { useAnswerInvitation, useCreateGroup, useDiscoverGroups, useGroupInvitations, useJoinGroup, usePublicGroup } from '../queries';
import { chatRoutes } from '../routes';
import type { GroupPosting, GroupVisibility, PublicGroup } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;
const routes = chatRoutes('advocate');

function errorText(error: unknown, fallback: string): string | null {
  if (!error) return null;
  return error instanceof Error ? error.message : fallback;
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  const layout = useDeviceLayout();
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function NewGroupScreen() {
  const { t } = useTranslation();
  const create = useCreateGroup();
  const { practices } = useCurrentPractice();
  const chambers = practices.filter((practice) => practice.type === 'chamber' && (practice.role === 'owner' || practice.role === 'admin'));
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<GroupVisibility>('private');
  const [approval, setApproval] = useState(true);
  const [posting, setPosting] = useState<GroupPosting>('everyone');
  const [chamber, setChamber] = useState('');
  const fields = create.error && 'errors' in create.error ? ((create.error as { errors?: Record<string, string[]> }).errors ?? {}) : {};

  return (
    <Page title={t('chat.groups.new')}>
      <Card style={styles.gap}>
        <TextField label={t('chat.groups.name')} value={name} onChangeText={setName} maxLength={80} error={fields.name?.[0]} testID="group-name" />
        <TextField label={t('chat.groups.description')} value={description} onChangeText={setDescription} multiline maxLength={500} style={practiceStyles.multiline} />
        <ChoiceChips<GroupVisibility>
          label={t('chat.groups.visibilityLabel')}
          value={visibility}
          onChange={setVisibility}
          hint={t(`chat.groups.visibilityHint.${visibility}`)}
          options={(['private', 'public'] as GroupVisibility[]).map((value) => ({ value, label: t(`chat.groups.visibility.${value}`) }))}
          testID="group-visibility"
        />
        <ToggleRow label={t('chat.groups.joinApproval')} description={t('chat.groups.joinApprovalHint')} value={approval} onChange={setApproval} />
        <ToggleRow label={t('chat.groups.adminsOnlyPosting')} value={posting === 'admins'} onChange={(on) => setPosting(on ? 'admins' : 'everyone')} />
        {chambers.length > 0 ? (
          <ChoiceChips<string>
            label={t('chat.groups.chamber')}
            hint={t('chat.groups.chamberHint')}
            value={chamber}
            onChange={setChamber}
            options={[{ value: '', label: t('chat.groups.noChamber') }, ...chambers.map((practice) => ({ value: practice.uuid, label: practice.name }))]}
            testID="group-chamber"
          />
        ) : null}
        {create.error ? <Notice tone="danger" message={errorText(create.error, t('practice.loadError')) ?? ''} testID="group-error" /> : null}
        <Button
          title={t('chat.groups.create')}
          icon={UsersRound}
          disabled={name.trim().length < 2}
          loading={create.isPending}
          onPress={() =>
            create.mutate(
              { name: name.trim(), description: description.trim() || null, visibility, join_approval: approval, posting, chamber: chamber || null },
              { onSuccess: (conversation) => router.replace(routes.conversation(conversation.uuid)) },
            )
          }
          testID="create-group"
        />
      </Card>
    </Page>
  );
}

function GroupCard({ group, action }: { group: PublicGroup; action?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Card style={styles.gap} testID={`group-${group.uuid}`}>
      <View style={styles.row}>
        <Initials text={group.initials} size={44} tone="group" />
        <View style={styles.flex}>
          <Text weight="semibold">{group.name}</Text>
          <Text variant="caption">{t('chat.members', { count: group.member_count })}</Text>
        </View>
      </View>
      {group.description ? <Text variant="small">{group.description}</Text> : null}
      <View style={practiceStyles.wrapRow}>
        {group.join_approval ? <Badge label={t('chat.groups.approvalNeeded')} tone="warning" /> : null}
        {group.chamber ? <Badge label={group.chamber.name} tone="accent" /> : null}
        {group.my_status !== 'none' ? <Badge label={t(`chat.groups.status.${group.my_status}`)} tone="primary" /> : null}
      </View>
      {action}
    </Card>
  );
}

function JoinButton({ group }: { group: PublicGroup }) {
  const { t } = useTranslation();
  const join = useJoinGroup();
  if (group.my_status === 'member') {
    return <Button title={t('chat.groups.open')} variant="secondary" onPress={() => router.push(routes.conversation(group.uuid))} />;
  }
  if (group.my_status === 'requested') return <Text variant="small">{t('chat.groups.requestPending')}</Text>;
  if (group.my_status === 'invited') return <Button title={t('chat.groups.seeInvitation')} variant="secondary" onPress={() => router.push(routes.groupInvitations)} />;
  return (
    <View style={styles.gap}>
      <Button
        title={group.join_approval ? t('chat.groups.requestJoin') : t('chat.groups.join')}
        loading={join.isPending}
        onPress={() =>
          join.mutate(
            { uuid: group.uuid },
            { onSuccess: (result) => (result.status === 'joined' ? router.push(routes.conversation(group.uuid)) : undefined) },
          )
        }
        testID={`join-${group.uuid}`}
      />
      {join.isSuccess && join.data.status === 'requested' ? <Notice tone="success" message={t('chat.groups.requestSent')} /> : null}
      {join.error ? <Notice tone="danger" message={errorText(join.error, t('practice.loadError')) ?? ''} /> : null}
    </View>
  );
}

export function DiscoverGroupsScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const [page, setPage] = usePage(q);
  const groups = useDiscoverGroups(q, page);
  return (
    <Page title={t('chat.groups.discover')}>
      <TextField label={t('chat.groups.search')} value={search} onChangeText={setSearch} returnKeyType="search" testID="discover-search" />
      {!groups.data ? (
        <QueryState isPending={groups.isPending} isError={groups.isError} error={groups.error} retrying={groups.isFetching} onRetry={() => void groups.refetch()} />
      ) : groups.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={q ? SearchX : Compass} title={t('chat.groups.discoverEmptyTitle')} description={t('chat.groups.discoverEmptyDescription')} />
        </Card>
      ) : (
        groups.data.items.map((group) => <GroupCard key={group.uuid} group={group} action={<JoinButton group={group} />} />)
      )}
      {groups.data ? <Pager pagination={groups.data.pagination} onChange={setPage} /> : null}
    </Page>
  );
}

export function GroupInvitationsScreen() {
  const { t } = useTranslation();
  const invitations = useGroupInvitations();
  const answer = useAnswerInvitation();
  const items = invitations.data?.items ?? [];
  return (
    <Page title={t('chat.groups.invitations')}>
      {answer.error ? <Notice tone="danger" message={errorText(answer.error, t('practice.loadError')) ?? ''} /> : null}
      {!invitations.data ? (
        <QueryState isPending={invitations.isPending} isError={invitations.isError} error={invitations.error} retrying={invitations.isFetching} onRetry={() => void invitations.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon={MailPlus} title={t('chat.groups.noInvitationsTitle')} description={t('chat.groups.noInvitationsDescription')} />
        </Card>
      ) : (
        items.map((invitation) => (
          <GroupCard
            key={invitation.uuid}
            group={invitation.group}
            action={
              <View style={styles.gap}>
                {invitation.invited_by ? <Text variant="small">{t('chat.groups.invitedBy', { name: invitation.invited_by.name })}</Text> : null}
                <View style={practiceStyles.wrapRow}>
                  <Button
                    title={t('chat.groups.accept')}
                    icon={Check}
                    size="sm"
                    loading={answer.isPending}
                    onPress={() =>
                      answer.mutate(
                        { uuid: invitation.uuid, accept: true },
                        { onSuccess: (result) => (result.conversation ? router.push(routes.conversation(result.conversation)) : undefined) },
                      )
                    }
                    testID={`accept-invitation-${invitation.uuid}`}
                  />
                  <Button title={t('chat.groups.decline')} icon={X} size="sm" variant="ghost" onPress={() => answer.mutate({ uuid: invitation.uuid, accept: false })} />
                </View>
              </View>
            }
          />
        ))
      )}
    </Page>
  );
}

/** A group's public page (e.g. from a push notification). Members go straight to the conversation. */
export function PublicGroupScreen() {
  const { t } = useTranslation();
  const { uuid: raw } = useLocalSearchParams<{ uuid: string }>();
  const uuid = String(raw ?? '');
  const group = usePublicGroup(uuid);
  return (
    <Page title={group.data?.name ?? t('chat.groups.group')}>
      {group.data ? (
        <GroupCard group={group.data} action={<JoinButton group={group.data} />} />
      ) : group.isError ? (
        <Card>
          <EmptyState icon={UsersRound} title={t('chat.groups.notFoundTitle')} description={t('chat.groups.notFoundDescription')} />
        </Card>
      ) : (
        <QueryState isPending={group.isPending} isError={false} onRetry={() => void group.refetch()} />
      )}
    </Page>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { padding: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  gap: { gap: tokens.space.sm + 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4 },
  flex: { flex: 1, minWidth: 0 },
}));
