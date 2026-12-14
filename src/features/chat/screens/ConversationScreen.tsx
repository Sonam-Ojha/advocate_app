/**
 * One conversation (Phase 14): bubbles (newest at the bottom), older messages when scrolling up,
 * ticks, reactions, replies, edit / delete / pin / forward / report, typing and presence in the
 * header, voice and file messages, and the composer above the keyboard. Messages typed without a
 * connection wait in the in-memory queue with their own `client_message_id` (D9).
 * Also embedded beside the list on tablets (`embedded`).
 */
import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Info, MessagesSquare } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, EmptyState, Notice, SkeletonList } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { ConversationAvatar, DaySeparator, MessageBubble, PendingBubble, SystemLine, TypingIndicator } from '../components';
import { Composer, type ComposerSubmit } from '../Composer';
import { canStillEdit, dayKey, dayLabel, presenceText } from '../format';
import { discardPending, enqueueMessage, retryPending, usePendingMessages } from '../outbox';
import {
  markDelivered,
  sendHeartbeat,
  sendTyping,
  useAppActive,
  useChatSettings,
  useConversation,
  useLoadOlder,
  useMarkRead,
  useMessageActions,
  useMessages,
} from '../queries';
import { useConversationEvents } from '../realtime';
import { chatRoutes, type ChatRole } from '../routes';
import { ForwardSheet, MessageActionsSheet, ReportSheet } from '../sheets';
import type { ConversationDetail, Message, PendingMessage, ReplyRef } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

type Row =
  | { kind: 'message'; key: string; message: Message }
  | { kind: 'pending'; key: string; item: PendingMessage }
  | { kind: 'day'; key: string; label: string };

/** Oldest → newest with day separators, then reversed for the inverted list. */
export function buildRows(messages: Message[], pending: PendingMessage[], label: (iso: string | null) => string): Row[] {
  const rows: Row[] = [];
  let day = '';
  const known = new Set(messages.map((m) => m.client_message_id).filter(Boolean));
  const entries: ({ at: string | null } & ({ message: Message } | { item: PendingMessage }))[] = [
    ...messages.map((message) => ({ at: message.created_at, message })),
    ...pending.filter((item) => !known.has(item.client_message_id)).map((item) => ({ at: item.created_at, item })),
  ];
  for (const entry of entries) {
    const key = dayKey(entry.at);
    if (key && key !== day) {
      day = key;
      rows.push({ kind: 'day', key: `day-${key}`, label: label(entry.at) });
    }
    if ('message' in entry) rows.push({ kind: 'message', key: entry.message.uuid, message: entry.message });
    else rows.push({ kind: 'pending', key: `pending-${entry.item.client_message_id}`, item: entry.item });
  }
  return rows.reverse();
}

function useKeyboardOffset(embedded: boolean): number {
  const insets = useSafeAreaInsets();
  const layout = useDeviceLayout();
  if (Platform.OS !== 'ios' || embedded) return 0;
  return insets.top + (layout.isTablet ? 50 : layout.isLandscape ? 32 : 44);
}

function HeaderTitle({ detail, typing, onPress }: { detail: ConversationDetail; typing: string | null; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const subtitle = typing
    ? t('chat.typingNamed', { name: typing })
    : detail.type === 'direct'
      ? presenceText(detail.other?.presence, i18n.language, t)
      : detail.type === 'group'
        ? t('chat.members', { count: detail.group?.member_count ?? detail.members.length })
        : detail.case?.case_number ?? t('chat.caseThread');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('chat.info.open', { name: detail.title })} onPress={onPress} style={styles.headerTitle} testID="conversation-header">
      <ConversationAvatar conversation={detail} size={34} />
      <View style={styles.flex}>
        <Text weight="semibold" numberOfLines={1}>
          {detail.title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone={typing || detail.other?.presence?.online ? 'primary' : 'muted'} numberOfLines={1} testID="conversation-subtitle">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function ConversationScreen({ role }: { role: ChatRole }) {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  return <ConversationView uuid={String(uuid ?? '')} role={role} />;
}

export function ConversationView({ uuid, role, embedded = false }: { uuid: string; role: ChatRole; embedded?: boolean }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const me = user?.uuid ?? null;
  const layout = useDeviceLayout();
  const routes = chatRoutes(role);
  const keyboardOffset = useKeyboardOffset(embedded);
  const active = useAppActive();

  const detail = useConversation(uuid);
  const messages = useMessages(uuid);
  const settings = useChatSettings();
  const pending = usePendingMessages(uuid);
  const direct = detail.data?.type === 'direct';
  const typing = useConversationEvents(uuid, me, direct);
  const older = useLoadOlder(uuid);
  const markRead = useMarkRead(uuid);
  const actions = useMessageActions(uuid);

  const [replyTo, setReplyTo] = useState<ReplyRef | null>(null);
  const [editing, setEditing] = useState<{ uuid: string; body: string } | null>(null);
  const [selected, setSelected] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [reporting, setReporting] = useState<{ type: 'message'; id: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const lastTyping = useRef(0);
  const lastRead = useRef<string | null>(null);
  const delivered = useRef<string | null>(null);

  const limits = settings.data?.limits;
  const loaded = messages.data?.items;
  const items = useMemo(() => loaded ?? [], [loaded]);
  const rows = useMemo(() => buildRows(items, pending, (iso) => dayLabel(iso, i18n.language, t)), [items, pending, i18n.language, t]);
  const group = detail.data?.type === 'group';

  // Presence: say we are here while the conversation is open.
  useEffect(() => {
    if (!active || !uuid) return;
    void sendHeartbeat();
    const timer = setInterval(() => void sendHeartbeat(), 60_000);
    return () => clearInterval(timer);
  }, [active, uuid]);

  // Read receipts: everything shown is read while the app is in front.
  const newest = items.length > 0 ? items[items.length - 1] : null;
  const newestIncoming = newest && newest.sender?.uuid !== me && newest.type !== 'system' ? newest.uuid : null;
  const { mutate: markReadMutate } = markRead;
  useEffect(() => {
    if (!active || !newest || lastRead.current === newest.uuid) return;
    if (newestIncoming || (detail.data?.unread_count ?? 0) > 0) {
      lastRead.current = newest.uuid;
      markReadMutate(newest.uuid);
    }
  }, [active, newest, newestIncoming, detail.data?.unread_count, markReadMutate]);

  // Delivered ticks for the sender even when the app is in the background.
  useEffect(() => {
    if (!newestIncoming || active || delivered.current === newestIncoming) return;
    delivered.current = newestIncoming;
    void markDelivered(uuid, newestIncoming);
  }, [newestIncoming, active, uuid]);

  const onTyping = () => {
    const now = Date.now();
    if (now - lastTyping.current < 5000) return;
    lastTyping.current = now;
    void sendTyping(uuid);
  };

  const submit = (input: ComposerSubmit) => {
    setActionError(null);
    if (editing) {
      actions.edit.mutate(
        { uuid: editing.uuid, body: input.body },
        { onSuccess: () => setEditing(null), onError: (error) => setActionError(error instanceof Error ? error.message : t('practice.loadError')) },
      );
      return;
    }
    if (input.voice) {
      enqueueMessage({ conversation: uuid, body: '', files: [input.voice.file], voice: { duration: input.voice.duration }, reply_to: replyTo });
    } else {
      enqueueMessage({ conversation: uuid, body: input.body, files: input.files, reply_to: replyTo });
    }
    setReplyTo(null);
  };

  const onAction = (action: Parameters<ComponentProps<typeof MessageActionsSheet>['onAction']>[0]) => {
    const message = selected;
    setSelected(null);
    if (!message) return;
    setActionError(null);
    const fail = (error: unknown) => setActionError(error instanceof Error ? error.message : t('practice.loadError'));
    if (typeof action === 'object') {
      actions.react.mutate({ uuid: message.uuid, emoji: action.react }, { onError: fail });
      return;
    }
    switch (action) {
      case 'reply':
        setReplyTo({
          uuid: message.uuid,
          sender_name: message.sender?.uuid === me ? t('chat.message.you') : (message.sender?.name ?? null),
          text: message.body,
          deleted: false,
          attachment_kind: message.attachments[0]?.kind ?? null,
        });
        break;
      case 'copy':
        void Clipboard.setStringAsync(message.body ?? '');
        break;
      case 'forward':
        setForwarding(message);
        break;
      case 'edit':
        setEditing({ uuid: message.uuid, body: message.body ?? '' });
        break;
      case 'delete':
        actions.remove.mutate(message.uuid, { onError: fail });
        break;
      case 'pin':
        actions.pin.mutate({ uuid: message.uuid, pinned: !message.pinned }, { onError: fail });
        break;
      case 'report':
        setReporting({ type: 'message', id: message.uuid });
        break;
    }
  };

  if (!uuid) return null;

  const info = detail.data;
  const notFound = detail.isError && !info;
  const can = info?.can ?? { send: false, manage: false, pin: false };
  const mineSelected = selected?.sender?.uuid === me;
  const myReaction = selected?.reactions.find((reaction) => me !== null && reaction.users.includes(me))?.emoji ?? null;

  const header = info ? <HeaderTitle detail={info} typing={typing} onPress={() => router.push(routes.info(uuid))} /> : null;

  const cannotSend = info
    ? info.blocked
      ? t('chat.blockedNotice')
      : info.closed
        ? t('chat.closedNotice')
        : !can.send
          ? t('chat.adminsOnlyNotice')
          : null
    : null;

  return (
    <SafeAreaView style={styles.safe} edges={embedded ? [] : ['left', 'right', 'bottom']} testID="conversation-screen">
      {embedded ? null : (
        <Stack.Screen
          options={{
            title: info?.title ?? t('chat.title'),
            headerTitle: header ? () => header : undefined,
            headerRight: info
              ? () => (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('chat.info.title')} onPress={() => router.push(routes.info(uuid))} hitSlop={8} style={styles.headerButton} testID="open-info">
                    <Info size={22} color={c.primary} />
                  </Pressable>
                )
              : undefined,
          }}
        />
      )}
      {embedded && info ? (
        <View style={styles.embeddedHeader}>
          {header}
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.info.title')} onPress={() => router.push(routes.info(uuid))} hitSlop={8} style={styles.headerButton}>
            <Info size={22} color={c.primary} />
          </Pressable>
        </View>
      ) : null}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={keyboardOffset}>
        {notFound ? (
          <View style={styles.center}>
            <Card>
              <EmptyState icon={MessagesSquare} title={t('chat.notFoundTitle')} description={t('chat.notFoundDescription')} />
            </Card>
          </View>
        ) : (
          <FlatList
            inverted
            data={rows}
            keyExtractor={(row) => row.key}
            contentContainerStyle={[styles.list, { maxWidth: layout.contentMaxWidth + (embedded ? 0 : tokens.space.xl) }]}
            style={styles.flex}
            keyboardShouldPersistTaps="handled"
            // Long threads: render the newest screenful first and keep a modest window around it.
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={9}
            onEndReachedThreshold={0.3}
            onEndReached={() => {
              if (messages.data?.has_more && !older.isPending) older.mutate();
            }}
            ListFooterComponent={
              older.isPending ? (
                <ActivityIndicator color={c.primary} style={styles.older} />
              ) : messages.data?.has_more ? (
                <Button title={t('chat.loadOlder')} variant="ghost" size="sm" onPress={() => older.mutate()} style={styles.older} testID="load-older" />
              ) : undefined
            }
            ListEmptyComponent={
              messages.isPending ? (
                <View style={styles.loadingMessages} testID="messages-loading">
                  <SkeletonList rows={4} />
                </View>
              ) : (
                <View style={styles.emptyHint}>
                  <Text variant="small">{t('chat.emptyConversation')}</Text>
                </View>
              )
            }
            renderItem={({ item: row }) => {
              if (row.kind === 'day') return <DaySeparator label={row.label} />;
              if (row.kind === 'pending')
                return <PendingBubble item={row.item} onRetry={() => void retryPending(row.item.client_message_id)} onDiscard={() => discardPending(row.item.client_message_id)} />;
              const message = row.message;
              if (message.type === 'system') return <SystemLine message={message} />;
              const mine = message.sender?.uuid === me;
              return (
                <MessageBubble
                  message={message}
                  mine={mine}
                  me={me}
                  showSender={group || detail.data?.type === 'case'}
                  onLongPress={() => setSelected(message)}
                  onReact={(emoji, alreadyMine) => actions.react.mutate({ uuid: message.uuid, emoji: alreadyMine ? null : emoji })}
                />
              );
            }}
          />
        )}
        <TypingIndicator name={typing} />
        {actionError ? (
          <View style={styles.notice}>
            <Notice tone="danger" message={actionError} testID="chat-action-error" />
          </View>
        ) : null}
        {notFound ? null : cannotSend ? (
          <View style={styles.notice}>
            <Notice tone="info" message={cannotSend} testID="cannot-send" />
          </View>
        ) : info ? (
          <Composer
            maxLength={limits?.max_length ?? 4000}
            maxFiles={limits?.max_files ?? 5}
            maxMb={limits?.max_upload_mb}
            voiceMaxSeconds={limits?.voice_max_seconds ?? 300}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            editing={editing}
            onCancelEdit={() => setEditing(null)}
            onSubmit={submit}
            onTyping={onTyping}
            saving={actions.edit.isPending}
          />
        ) : null}
      </KeyboardAvoidingView>

      <MessageActionsSheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        options={{
          reactions: settings.data?.reactions ?? [],
          myReaction,
          canReply: can.send,
          canCopy: Boolean(selected?.body),
          canForward: Boolean(selected && (selected.body || selected.attachments.length > 0)),
          canEdit: Boolean(mineSelected && selected?.type === 'text' && canStillEdit(selected.created_at, limits?.edit_minutes ?? 60)),
          canDelete: Boolean(mineSelected || can.manage),
          canPin: can.pin,
          pinned: Boolean(selected?.pinned),
          canReport: Boolean(selected && !mineSelected),
        }}
        onAction={onAction}
      />
      <ForwardSheet
        visible={forwarding !== null}
        onClose={() => {
          actions.forward.reset();
          setForwarding(null);
        }}
        exclude={uuid}
        max={5}
        pending={actions.forward.isPending}
        error={actions.forward.error instanceof Error ? actions.forward.error.message : null}
        onForward={(targets) => {
          if (!forwarding) return;
          actions.forward.mutate({ uuid: forwarding.uuid, conversations: targets }, { onSuccess: () => setForwarding(null) });
        }}
      />
      <ReportSheet visible={reporting !== null} onClose={() => setReporting(null)} subject={reporting} />
    </SafeAreaView>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1, minWidth: 0 },
  list: { paddingVertical: tokens.space.sm, width: '100%', alignSelf: 'center', flexGrow: 1 },
  older: { alignSelf: 'center', marginVertical: tokens.space.sm },
  loadingMessages: { width: '100%', marginVertical: tokens.space.sm, transform: [{ scaleY: -1 }] },
  emptyHint: { alignItems: 'center', padding: tokens.space.lg, transform: [{ scaleY: -1 }] },
  center: { flex: 1, justifyContent: 'center', padding: tokens.space.md },
  notice: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, maxWidth: 260 },
  headerButton: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  embeddedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
    backgroundColor: c.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
}));
