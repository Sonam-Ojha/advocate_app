/**
 * Conversation info (Phase 14): members, media and documents, pin / mute / archive, block,
 * report; for group admins: edit, photo, invite, requests, roles, removal, transfer; leave.
 * The server decides every permission; controls only follow `my_role` and `can`.
 */
import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  Archive,
  ArchiveRestore,
  Ban,
  BellOff,
  BellRing,
  Camera,
  Check,
  Crown,
  FileText,
  Flag,
  ImageIcon,
  LogOut,
  Pin,
  PinOff,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice, SegmentedControl, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { openProtectedFile, pickImages } from '@/features/documents/files';
import { formatBytes } from '@/features/documents/format';
import { ToggleRow } from '@/features/finance/components';
import { ChoiceChips, ConfirmAction, Pager, QueryState, Section, practiceStyles } from '@/features/practice/components';
import { useDebouncedValue } from '@/features/practice/hooks';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { ConversationAvatar, Initials } from '../components';
import { inboxTime, presenceText } from '../format';
import { useBlockActions, useContacts, useConversation, useConversationSettings, useGroupAdmin, useGroupRequests, useMedia } from '../queries';
import { chatRoutes, type ChatRole } from '../routes';
import { ReportSheet } from '../sheets';
import type { ConversationDetail, ConversationMember, GroupPosting, GroupVisibility, MuteChoice, ReportSubject } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

function message(error: unknown, fallback: string): string | null {
  if (!error) return null;
  return error instanceof Error ? error.message : fallback;
}

export function ConversationInfoScreen({ role }: { role: ChatRole }) {
  const { t } = useTranslation();
  const { uuid: raw } = useLocalSearchParams<{ uuid: string }>();
  const uuid = String(raw ?? '');
  const layout = useDeviceLayout();
  const detail = useConversation(uuid);
  const info = detail.data;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title: t('chat.info.title') }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
          {info ? <InfoBody info={info} role={role} /> : <QueryState isPending={detail.isPending} isError={detail.isError} error={detail.error} retrying={detail.isFetching} skeleton="detail" onRetry={() => void detail.refetch()} />}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoBody({ info, role }: { info: ConversationDetail; role: ChatRole }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const routes = chatRoutes(role);
  const settings = useConversationSettings(info.uuid);
  const blocks = useBlockActions();
  const [report, setReport] = useState<{ type: ReportSubject; id: string } | null>(null);
  const group = info.type === 'group';
  const myRole = info.group?.my_role ?? null;
  const admin = group && (myRole === 'owner' || myRole === 'admin');
  const owner = group && myRole === 'owner';
  const other = info.other;

  const mute = (choice: MuteChoice | null) => settings.mutate({ mute: choice });
  const settingsError = message(settings.error ?? blocks.block.error ?? blocks.unblock.error, t('practice.loadError'));

  return (
    <>
      <Card style={styles.headerCard} testID="conversation-info">
        <ConversationAvatar conversation={info} size={72} />
        <Text variant="title" style={styles.center}>
          {info.title}
        </Text>
        {info.type === 'direct' && other ? (
          <Text variant="small" style={styles.center}>
            {presenceText(other.presence, i18n.language, t) ?? t(`chat.roles.${other.role}`)}
          </Text>
        ) : null}
        {info.type === 'case' && info.case ? (
          <Text variant="small" style={styles.center}>
            {[info.case.case_number, t('chat.caseThread')].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        {group && info.group?.description ? (
          <Text variant="small" style={styles.center}>
            {info.group.description}
          </Text>
        ) : null}
        {group ? (
          <View style={practiceStyles.wrapRow}>
            <Badge label={t(`chat.groups.visibility.${info.group?.visibility ?? 'private'}`)} tone="primary" />
            {info.group?.posting === 'admins' ? <Badge label={t('chat.groups.adminsOnly')} tone="warning" /> : null}
            {info.group?.chamber ? <Badge label={info.group.chamber.name} tone="accent" /> : null}
          </View>
        ) : null}
      </Card>

      <Section title={t('chat.info.settings')}>
        <View style={styles.gap}>
          <Button
            title={info.pinned ? t('chat.info.unpin') : t('chat.info.pin')}
            icon={info.pinned ? PinOff : Pin}
            variant="secondary"
            onPress={() => settings.mutate({ pinned: !info.pinned })}
            testID="toggle-pin"
          />
          {info.muted ? (
            <View style={styles.gap}>
              <Text variant="small">
                {info.muted_until ? t('chat.info.mutedUntil', { time: inboxTime(info.muted_until, i18n.language, t) }) : t('chat.info.mutedAlways')}
              </Text>
              <Button title={t('chat.info.unmute')} icon={BellRing} variant="secondary" onPress={() => mute(null)} testID="unmute" />
            </View>
          ) : (
            <View style={styles.gap}>
              <Text variant="label">{t('chat.info.mute')}</Text>
              <View style={practiceStyles.wrapRow}>
                {(['8h', '1w', 'always'] as MuteChoice[]).map((choice) => (
                  <Button key={choice} title={t(`chat.info.muteFor.${choice}`)} icon={BellOff} size="sm" variant="secondary" onPress={() => mute(choice)} testID={`mute-${choice}`} />
                ))}
              </View>
            </View>
          )}
          <Button
            title={info.archived ? t('chat.info.unarchive') : t('chat.info.archive')}
            icon={info.archived ? ArchiveRestore : Archive}
            variant="secondary"
            onPress={() => settings.mutate({ archived: !info.archived })}
            testID="toggle-archive"
          />
          {info.type === 'direct' && other ? (
            info.blocked ? (
              <Button title={t('chat.info.unblock', { name: other.name })} icon={ShieldOff} variant="secondary" onPress={() => blocks.unblock.mutate(other.uuid)} testID="unblock" />
            ) : (
              <ConfirmAction
                label={t('chat.info.block', { name: other.name })}
                question={t('chat.info.blockConfirm', { name: other.name })}
                confirmLabel={t('chat.info.blockShort')}
                icon={Ban}
                variant="ghost"
                pending={blocks.block.isPending}
                onConfirm={() => blocks.block.mutate(other.uuid)}
              />
            )
          ) : null}
          {info.type === 'direct' && other ? (
            <Button title={t('chat.info.reportPerson')} icon={Flag} variant="ghost" onPress={() => setReport({ type: 'user', id: other.uuid })} testID="report-user" />
          ) : null}
          {group ? <Button title={t('chat.info.reportGroup')} icon={Flag} variant="ghost" onPress={() => setReport({ type: 'group', id: info.uuid })} testID="report-group" /> : null}
          {settingsError ? <Notice tone="danger" message={settingsError} /> : null}
        </View>
      </Section>

      {admin ? <GroupEditor info={info} owner={owner} /> : null}
      {admin && info.group?.join_approval ? <GroupRequests uuid={info.uuid} /> : null}
      {admin ? <InviteMembers info={info} /> : null}

      <Members info={info} me={user?.uuid ?? null} admin={admin} owner={owner} />
      <MediaLibrary uuid={info.uuid} />

      {group && myRole ? <LeaveGroup info={info} owner={owner} onLeft={() => router.replace(routes.home('groups'))} /> : null}

      <ReportSheet visible={report !== null} onClose={() => setReport(null)} subject={report} />
    </>
  );
}

function GroupEditor({ info, owner }: { info: ConversationDetail; owner: boolean }) {
  const { t } = useTranslation();
  const admin = useGroupAdmin(info.uuid);
  const [name, setName] = useState(info.title);
  const [description, setDescription] = useState(info.group?.description ?? '');
  const [visibility, setVisibility] = useState<GroupVisibility>(info.group?.visibility ?? 'private');
  const [posting, setPosting] = useState<GroupPosting>(info.group?.posting ?? 'everyone');
  const [approval, setApproval] = useState(info.group?.join_approval ?? false);
  const [saved, setSaved] = useState(false);
  const error = message(admin.update.error ?? admin.photo.error, t('practice.loadError'));

  return (
    <Section title={t('chat.groups.edit')} testID="group-editor">
      <View style={styles.gap}>
        <View style={practiceStyles.wrapRow}>
          <Button
            title={t('chat.groups.changePhoto')}
            icon={Camera}
            size="sm"
            variant="secondary"
            loading={admin.photo.isPending}
            onPress={async () => {
              const outcome = await pickImages(1).catch(() => null);
              if (outcome && 'files' in outcome && outcome.files[0]) admin.photo.mutate(outcome.files[0]);
            }}
            testID="group-photo"
          />
          {info.group?.has_photo ? <Button title={t('chat.groups.removePhoto')} icon={Trash2} size="sm" variant="ghost" onPress={() => admin.photo.mutate(null)} /> : null}
        </View>
        <TextField label={t('chat.groups.name')} value={name} onChangeText={setName} maxLength={80} />
        <TextField label={t('chat.groups.description')} value={description} onChangeText={setDescription} multiline maxLength={500} style={practiceStyles.multiline} />
        <ChoiceChips<GroupVisibility>
          label={t('chat.groups.visibilityLabel')}
          value={visibility}
          onChange={setVisibility}
          options={(['private', 'public'] as GroupVisibility[]).map((value) => ({ value, label: t(`chat.groups.visibility.${value}`) }))}
        />
        <ToggleRow label={t('chat.groups.joinApproval')} description={t('chat.groups.joinApprovalHint')} value={approval} onChange={setApproval} />
        <ToggleRow label={t('chat.groups.adminsOnlyPosting')} value={posting === 'admins'} onChange={(on) => setPosting(on ? 'admins' : 'everyone')} />
        {owner ? null : <Text variant="caption">{t('chat.groups.ownerHint')}</Text>}
        {saved && !error ? <Notice tone="success" message={t('chat.groups.saved')} /> : null}
        {error ? <Notice tone="danger" message={error} /> : null}
        <Button
          title={t('chat.groups.save')}
          icon={Check}
          loading={admin.update.isPending}
          disabled={name.trim().length < 2}
          onPress={() =>
            admin.update.mutate(
              { name: name.trim(), description: description.trim() || null, visibility, posting, join_approval: approval },
              { onSuccess: () => setSaved(true) },
            )
          }
          testID="save-group"
        />
      </View>
    </Section>
  );
}

function GroupRequests({ uuid }: { uuid: string }) {
  const { t } = useTranslation();
  const requests = useGroupRequests(uuid, true);
  const admin = useGroupAdmin(uuid);
  const joins = (requests.data?.items ?? []).filter((item) => item.type === 'join');
  return (
    <Section title={t('chat.groups.requests')} testID="group-requests">
      {joins.length === 0 ? <Text variant="small">{t('chat.groups.noRequests')}</Text> : null}
      {joins.map((request) => (
        <View key={request.uuid} style={styles.memberRow}>
          <Initials text={request.user.initials} size={36} />
          <View style={styles.flex}>
            <Text weight="medium">{request.user.name}</Text>
            {request.message ? <Text variant="small">{request.message}</Text> : null}
          </View>
          <Button title={t('chat.groups.approve')} size="sm" icon={Check} onPress={() => admin.decide.mutate({ request: request.uuid, approve: true })} />
          <Button title={t('chat.groups.decline')} size="sm" variant="ghost" icon={X} onPress={() => admin.decide.mutate({ request: request.uuid, approve: false })} />
        </View>
      ))}
    </Section>
  );
}

function InviteMembers({ info }: { info: ConversationDetail }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const q = useDebouncedValue(search.trim());
  const contacts = useContacts(q, open);
  const admin = useGroupAdmin(info.uuid);
  const memberIds = new Set(info.members.map((member) => member.uuid));
  const candidates = (contacts.data?.items ?? []).filter((contact) => contact.role === 'advocate' && !memberIds.has(contact.uuid));
  if (!open) {
    return (
      <Card>
        <Button title={t('chat.groups.invite')} icon={UserPlus} variant="secondary" onPress={() => setOpen(true)} testID="open-invite" />
      </Card>
    );
  }
  return (
    <Section title={t('chat.groups.invite')} description={t('chat.groups.inviteHint')}>
      <View style={styles.gap}>
        <TextField label={t('chat.newChatSearch')} value={search} onChangeText={setSearch} />
        {candidates.length === 0 ? <Text variant="small">{contacts.isPending ? t('chat.loading') : t('chat.groups.noCandidates')}</Text> : null}
        {candidates.map((contact) => {
          const checked = picked.includes(contact.uuid);
          return (
            <Pressable
              key={contact.uuid}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={contact.name}
              onPress={() => setPicked((current) => (checked ? current.filter((id) => id !== contact.uuid) : [...current, contact.uuid]))}
              style={[styles.memberRow, checked && styles.selectedRow]}
            >
              <Initials text={contact.initials} size={36} />
              <Text weight="medium" style={styles.flex}>
                {contact.name}
              </Text>
              {checked ? <Check size={18} color={c.primary} /> : null}
            </Pressable>
          );
        })}
        {admin.invite.isSuccess ? <Notice tone="success" message={t('chat.groups.invited', { count: admin.invite.data?.count ?? 0 })} /> : null}
        {admin.invite.error ? <Notice tone="danger" message={message(admin.invite.error, t('practice.loadError')) ?? ''} /> : null}
        <Button
          title={t('chat.groups.sendInvites', { count: picked.length })}
          icon={UserPlus}
          disabled={picked.length === 0}
          loading={admin.invite.isPending}
          onPress={() => admin.invite.mutate(picked, { onSuccess: () => setPicked([]) })}
          testID="send-invites"
        />
      </View>
    </Section>
  );
}

function Members({ info, me, admin, owner }: { info: ConversationDetail; me: string | null; admin: boolean; owner: boolean }) {
  const { t, i18n } = useTranslation();
  const tools = useGroupAdmin(info.uuid);
  const [selected, setSelected] = useState<string | null>(null);
  const error = message(tools.setRole.error ?? tools.removeMember.error ?? tools.transfer.error, t('practice.loadError'));
  return (
    <Section title={t('chat.members', { count: info.members.length })} testID="members">
      {info.members.map((member: ConversationMember) => {
        const self = member.uuid === me;
        const canManage = admin && !self && member.member_role !== 'owner' && (owner || member.member_role === 'member');
        return (
          <View key={member.uuid} style={styles.gap}>
            <Pressable
              accessibilityRole={canManage ? 'button' : undefined}
              accessibilityLabel={member.name}
              disabled={!canManage}
              onPress={() => setSelected(selected === member.uuid ? null : member.uuid)}
              style={styles.memberRow}
              testID={`member-${member.uuid}`}
            >
              <Initials text={member.initials} size={36} />
              <View style={styles.flex}>
                <Text weight="medium">{self ? t('chat.info.you', { name: member.name }) : member.name}</Text>
                <Text variant="caption">{presenceText(member.presence, i18n.language, t) ?? t(`chat.roles.${member.role}`)}</Text>
              </View>
              {member.member_role !== 'member' ? <Badge label={t(`chat.memberRoles.${member.member_role}`)} tone={member.member_role === 'owner' ? 'accent' : 'primary'} /> : null}
            </Pressable>
            {canManage && selected === member.uuid ? (
              <View style={[practiceStyles.wrapRow, styles.memberTools]}>
                {member.member_role === 'member' ? (
                  <Button title={t('chat.groups.makeAdmin')} size="sm" variant="secondary" icon={Shield} onPress={() => tools.setRole.mutate({ user: member.uuid, role: 'admin' })} />
                ) : (
                  <Button title={t('chat.groups.removeAdmin')} size="sm" variant="secondary" icon={ShieldOff} onPress={() => tools.setRole.mutate({ user: member.uuid, role: 'member' })} />
                )}
                {owner ? (
                  <ConfirmAction
                    label={t('chat.groups.transfer')}
                    question={t('chat.groups.transferConfirm', { name: member.name })}
                    confirmLabel={t('chat.groups.transfer')}
                    icon={Crown}
                    pending={tools.transfer.isPending}
                    onConfirm={() => tools.transfer.mutate(member.uuid)}
                  />
                ) : null}
                <ConfirmAction
                  label={t('chat.groups.removeMember')}
                  question={t('chat.groups.removeConfirm', { name: member.name })}
                  confirmLabel={t('chat.groups.removeMember')}
                  icon={UserMinus}
                  variant="ghost"
                  pending={tools.removeMember.isPending}
                  onConfirm={() => tools.removeMember.mutate(member.uuid)}
                />
              </View>
            ) : null}
          </View>
        );
      })}
      {error ? <Notice tone="danger" message={error} /> : null}
    </Section>
  );
}

function MediaLibrary({ uuid }: { uuid: string }) {
  const { t, i18n } = useTranslation();
  const [kind, setKind] = useState<'image' | 'document' | 'audio'>('image');
  const [page, setPage] = useState(1);
  const media = useMedia(uuid, kind, page);
  const [failed, setFailed] = useState(false);
  return (
    <Section title={t('chat.info.media')} testID="media-library">
      <SegmentedControl<'image' | 'document' | 'audio'>
        label={t('chat.info.media')}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setPage(1);
        }}
        options={[
          { value: 'image', label: t('chat.info.mediaKinds.image') },
          { value: 'document', label: t('chat.info.mediaKinds.document') },
          { value: 'audio', label: t('chat.info.mediaKinds.audio') },
        ]}
      />
      {media.data?.items.length === 0 ? <Text variant="small">{t('chat.info.noMedia')}</Text> : null}
      {media.data?.items.map((item) => (
        <Pressable
          key={item.uuid}
          accessibilityRole="button"
          accessibilityLabel={t('chat.attachment.open', { name: item.name })}
          onPress={() => {
            setFailed(false);
            openProtectedFile(`/chat/attachments/${item.uuid}${item.kind === 'document' ? '?download=1' : ''}`, item.name).catch(() => setFailed(true));
          }}
          style={styles.memberRow}
        >
          {item.kind === 'image' ? <ImageIcon size={20} color={c.primary} /> : <FileText size={20} color={c.primary} />}
          <View style={styles.flex}>
            <Text variant="label" numberOfLines={1}>
              {item.name}
            </Text>
            <Text variant="caption">
              {[item.sender_name, item.size_bytes ? formatBytes(item.size_bytes, i18n.language) : null, inboxTime(item.created_at, i18n.language, t)].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Pressable>
      ))}
      {failed ? <Notice tone="danger" message={t('chat.attachment.openFailed')} /> : null}
      {media.data ? <Pager pagination={media.data.pagination} onChange={setPage} /> : null}
    </Section>
  );
}

function LeaveGroup({ info, owner, onLeft }: { info: ConversationDetail; owner: boolean; onLeft: () => void }) {
  const { t } = useTranslation();
  const admin = useGroupAdmin(info.uuid);
  const othersExist = info.members.length > 1;
  return (
    <Card style={styles.gap}>
      {owner && othersExist ? <Text variant="small">{t('chat.groups.ownerMustTransfer')}</Text> : null}
      <ConfirmAction
        label={t('chat.groups.leave')}
        question={t('chat.groups.leaveConfirm')}
        confirmLabel={t('chat.groups.leave')}
        icon={LogOut}
        variant="danger"
        pending={admin.leave.isPending}
        onConfirm={() => admin.leave.mutate(undefined, { onSuccess: onLeft })}
      />
      {admin.leave.error ? <Notice tone="danger" message={message(admin.leave.error, t('practice.loadError')) ?? ''} testID="leave-error" /> : null}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { padding: tokens.space.md, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  headerCard: { alignItems: 'center', gap: tokens.space.sm },
  center: { textAlign: 'center' },
  gap: { gap: tokens.space.sm },
  flex: { flex: 1, minWidth: 0 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 8, paddingVertical: tokens.space.xs, borderRadius: tokens.radius.control },
  selectedRow: { backgroundColor: c.primarySoft },
  memberTools: { paddingLeft: tokens.space.xxl },
}));
