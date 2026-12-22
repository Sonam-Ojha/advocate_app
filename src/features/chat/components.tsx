/** Shared pieces of the chat screens (Phase 14): avatars, inbox rows, skeletons, bubbles, ticks. */
import { Image } from 'expo-image';
import { Check, CheckCheck, Clock, FileText, Forward, Megaphone, Pin, BellOff, Users, Briefcase, AlertCircle, RotateCcw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { openProtectedFile } from '@/features/documents/files';
import { formatBytes } from '@/features/documents/format';
import { useProtectedImage } from '@/features/documents/queries';
import { tokens } from '@/theme/tokens';

import { bubbleTime, inboxTime, previewText, systemText } from './format';
import { groupPhotoPath } from './queries';
import type { Attachment, Conversation, Message, MessageStatus, PendingMessage, Reaction } from './types';
import { VoicePlayer } from './voice';
import { themedStyles } from '@/theme/themedStyles';
import { useReducedMotion } from '@/lib/reducedMotion';

const c = tokens.color;

/** Initials in a soft circle, or the group photo; a green dot when a direct contact is online. */
export function ConversationAvatar({ conversation, size = 48 }: { conversation: Pick<Conversation, 'uuid' | 'type' | 'initials' | 'title' | 'group' | 'other'>; size?: number }) {
  const photo = useProtectedImage(conversation.type === 'group' ? groupPhotoPath(conversation.uuid, conversation.group) : null);
  const [failed, setFailed] = useState(false);
  const online = conversation.type === 'direct' && conversation.other?.presence?.online === true;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {photo.source && !photo.isError && !failed ? (
        <Image
          source={photo.source}
          cachePolicy="memory"
          contentFit="cover"
          onError={() => setFailed(true)}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Initials text={conversation.initials} size={size} tone={conversation.type === 'case' ? 'case' : conversation.type === 'group' ? 'group' : 'person'} />
      )}
      {online ? <View style={[styles.onlineDot, { right: 0, bottom: 0 }]} testID={`online-${conversation.uuid}`} /> : null}
    </View>
  );
}

export function Initials({ text, size = 40, tone = 'person' }: { text: string; size?: number; tone?: 'person' | 'group' | 'case' }) {
  const background = tone === 'case' ? c.accentSoft : tone === 'group' ? c.lavender : c.primarySoft;
  const color = tone === 'case' ? c.accentStrong : c.primary;
  return (
    <View style={[styles.initials, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }]}>
      <Text variant={size >= 44 ? 'body' : 'label'} weight="semibold" style={{ color }}>
        {text || '?'}
      </Text>
    </View>
  );
}

export function UnreadBadge({ count, testID }: { count: number; testID?: string }) {
  const { t } = useTranslation();
  if (count <= 0) return null;
  return (
    <View style={styles.unread} accessibilityLabel={t('chat.unreadCount', { count })} testID={testID}>
      <Text variant="caption" weight="semibold" tone="inverse">
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

/** One conversation in the inbox: avatar, title, last message, time, unread badge, pinned / muted. */
export function ConversationRow({
  conversation,
  onPress,
  selected,
  first,
  variant = 'list',
}: {
  conversation: Conversation;
  onPress: () => void;
  selected?: boolean;
  first?: boolean;
  /** 'airy': the phone chat home (flat messenger rows, a divider from the text column on). */
  variant?: 'list' | 'airy';
}) {
  const airy = variant === 'airy';
  const { t, i18n } = useTranslation();
  const preview = previewText(conversation.last_message, t, conversation.type === 'group');
  const unread = conversation.unread_count > 0;
  const TypeIcon = conversation.type === 'group' ? Users : conversation.type === 'case' ? Briefcase : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[conversation.title, unread ? t('chat.unreadCount', { count: conversation.unread_count }) : null, preview].filter(Boolean).join(', ')}
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      style={({ pressed }) =>
        airy
          ? [styles.row, styles.airyRow, (pressed || selected) && styles.rowPressed]
          : [styles.row, !first && styles.divider, (pressed || selected) && styles.rowPressed]
      }
      testID={`conversation-${conversation.uuid}`}
    >
      <ConversationAvatar conversation={conversation} size={airy ? 52 : 48} />
      <View style={[styles.rowText, airy && styles.airyText]}>
        <View style={styles.rowLine}>
          {TypeIcon ? <TypeIcon size={14} color={c.muted} /> : null}
          <Text weight={unread || airy ? 'semibold' : 'medium'} numberOfLines={1} style={[styles.flex, airy && styles.airyTitle]}>
            {conversation.title}
          </Text>
          <Text variant="caption" weight={unread ? 'semibold' : undefined} tone={unread ? 'primary' : 'muted'}>
            {inboxTime(conversation.last_message_at, i18n.language, t)}
          </Text>
        </View>
        <View style={styles.rowLine}>
          <Text variant="small" numberOfLines={1} style={styles.flex} tone={unread ? 'default' : 'muted'}>
            {preview}
          </Text>
          {conversation.pinned ? <Pin size={14} color={c.muted} accessibilityLabel={t('chat.pinned')} /> : null}
          {conversation.muted ? <BellOff size={14} color={c.muted} accessibilityLabel={t('chat.muted')} /> : null}
          <UnreadBadge count={conversation.unread_count} testID={`unread-${conversation.uuid}`} />
        </View>
      </View>
    </Pressable>
  );
}

/** Placeholder rows while the inbox loads (a gentle pulse). */
export function SkeletonRows({ count = 6, testID = 'chat-skeleton' }: { count?: number; testID?: string }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(0.6));
  useEffect(() => {
    // Still with "Reduce motion" on (and in tests).
    if (reduced || process.env.NODE_ENV === 'test') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);
  return (
    <Animated.View style={{ opacity }} accessibilityLabel={t('chat.loading')} accessibilityRole="progressbar" testID={testID}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[styles.row, index > 0 && styles.divider]}>
          <View style={[styles.skeletonCircle]} />
          <View style={styles.rowText}>
            <View style={[styles.skeletonLine, { width: '55%' }]} />
            <View style={[styles.skeletonLine, { width: '85%' }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

export function Ticks({ status, pending }: { status: MessageStatus | null; pending?: 'queued' | 'sending' | 'failed' }) {
  const { t } = useTranslation();
  if (pending === 'failed') return <AlertCircle size={14} color={c.primaryForeground} accessibilityLabel={t('chat.status.failed')} />;
  if (pending) return <Clock size={13} color={c.primaryForeground} accessibilityLabel={t('chat.status.sending')} testID="tick-sending" />;
  if (!status) return null;
  if (status === 'sent') return <Check size={14} color={c.primaryForeground} accessibilityLabel={t('chat.status.sent')} testID="tick-sent" />;
  return (
    <CheckCheck
      size={14}
      color={status === 'read' ? c.lavender : c.primaryForeground}
      strokeWidth={status === 'read' ? 3 : 2}
      accessibilityLabel={t(`chat.status.${status}`)}
      testID={`tick-${status}`}
    />
  );
}

export function DaySeparator({ label }: { label: string }) {
  return (
    <View style={styles.day} accessibilityRole="header">
      <Text variant="caption" style={styles.dayText}>
        {label}
      </Text>
    </View>
  );
}

export function SystemLine({ message }: { message: Pick<Message, 'system' | 'uuid'> }) {
  const { t } = useTranslation();
  return (
    <View style={styles.system} testID={`system-${message.uuid}`}>
      <Text variant="caption" style={styles.systemText}>
        {systemText(message.system, t)}
      </Text>
    </View>
  );
}

export function TypingIndicator({ name }: { name: string | null }) {
  const { t } = useTranslation();
  if (!name) return null;
  return (
    <View style={styles.typing} accessibilityLiveRegion="polite" testID="typing-indicator">
      <Text variant="caption" tone="primary">
        {name ? t('chat.typingNamed', { name }) : t('chat.typing')}
      </Text>
    </View>
  );
}

function ImageAttachment({ attachment }: { attachment: Attachment }) {
  const { t } = useTranslation();
  const image = useProtectedImage(`/chat/attachments/${attachment.uuid}`);
  const [failed, setFailed] = useState(false);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={t('chat.attachment.openImage', { name: attachment.name })}
      onPress={() => void openProtectedFile(`/chat/attachments/${attachment.uuid}`, attachment.name).catch(() => undefined)}
      testID={`image-${attachment.uuid}`}
    >
      {image.source && !image.isError && !failed ? (
        <Image source={image.source} cachePolicy="memory" contentFit="cover" onError={() => setFailed(true)} style={styles.image} accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.image, styles.imagePlaceholder]}>
          <Text variant="caption">{attachment.name}</Text>
        </View>
      )}
    </Pressable>
  );
}

function DocumentChip({ attachment, mine }: { attachment: Attachment; mine: boolean }) {
  const { t, i18n } = useTranslation();
  const [error, setError] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('chat.attachment.open', { name: attachment.name })}
      onPress={() => {
        setError(false);
        openProtectedFile(`/chat/attachments/${attachment.uuid}?download=1`, attachment.name).catch(() => setError(true));
      }}
      style={[styles.docChip, mine ? styles.docChipMine : styles.docChipTheirs]}
      testID={`document-${attachment.uuid}`}
    >
      <FileText size={20} color={mine ? c.primaryForeground : c.primary} />
      <View style={styles.flex}>
        <Text variant="label" weight="medium" numberOfLines={1} style={mine ? styles.onPrimary : undefined}>
          {attachment.name}
        </Text>
        <Text variant="caption" style={mine ? styles.onPrimaryMuted : undefined}>
          {[attachment.extension?.toUpperCase(), attachment.size_bytes ? formatBytes(attachment.size_bytes, i18n.language) : null].filter(Boolean).join(' · ')}
        </Text>
        {error ? (
          <Text variant="caption" tone={mine ? 'inverse' : 'danger'}>
            {t('chat.attachment.openFailed')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function Reactions({ reactions, me, onToggle }: { reactions: Reaction[]; me: string | null; onToggle: (emoji: string, mine: boolean) => void }) {
  const { t } = useTranslation();
  if (reactions.length === 0) return null;
  return (
    <View style={styles.reactions}>
      {reactions.map((reaction) => {
        const mine = me !== null && reaction.users.includes(me);
        return (
          <Pressable
            key={reaction.emoji}
            accessibilityRole="button"
            accessibilityLabel={t('chat.reactions.label', { emoji: reaction.emoji, count: reaction.count })}
            accessibilityState={{ selected: mine }}
            onPress={() => onToggle(reaction.emoji, mine)}
            style={[styles.reaction, mine && styles.reactionMine]}
          >
            <Text variant="caption" tone="default">
              {reaction.emoji} {reaction.count}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A message bubble: mine on the right in the primary colour, theirs on the left on white. */
export function MessageBubble({
  message,
  mine,
  showSender,
  me,
  onLongPress,
  onReact,
  highlight,
}: {
  message: Message;
  mine: boolean;
  showSender: boolean;
  me: string | null;
  onLongPress?: () => void;
  onReact?: (emoji: string, mine: boolean) => void;
  highlight?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const images = message.attachments.filter((a) => a.kind === 'image');
  const audio = message.attachments.filter((a) => a.kind === 'audio');
  const documents = message.attachments.filter((a) => a.kind === 'document');
  const label = [
    mine ? t('chat.message.you') : (message.sender?.name ?? ''),
    message.deleted ? t('chat.message.deleted') : message.body,
    bubbleTime(message.created_at, i18n.language),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={[styles.bubbleRow, mine ? styles.rowMine : styles.rowTheirs]}>
      <Pressable
        onLongPress={message.deleted ? undefined : onLongPress}
        delayLongPress={300}
        accessibilityRole="text"
        accessibilityLabel={label}
        accessibilityHint={message.deleted ? undefined : t('chat.message.actionsHint')}
        accessibilityActions={message.deleted ? undefined : [{ name: 'longpress', label: t('chat.message.actions') }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'longpress') onLongPress?.();
        }}
        style={[styles.bubble, mine ? styles.mine : styles.theirs, highlight && styles.highlight]}
        testID={`message-${message.uuid}`}
      >
        {showSender && !mine && message.sender ? (
          <Text variant="caption" weight="semibold" tone="primary">
            {message.sender.name}
          </Text>
        ) : null}
        {message.announcement ? (
          <View style={styles.meta}>
            <Megaphone size={12} color={mine ? c.primaryForeground : c.accentStrong} />
            <Text variant="caption" style={mine ? styles.onPrimaryMuted : undefined}>
              {t('chat.message.announcement')}
            </Text>
          </View>
        ) : null}
        {message.forwarded && !message.deleted ? (
          <View style={styles.meta}>
            <Forward size={12} color={mine ? c.primaryForeground : c.muted} />
            <Text variant="caption" style={mine ? styles.onPrimaryMuted : undefined}>
              {t('chat.message.forwarded')}
            </Text>
          </View>
        ) : null}
        {message.reply_to ? (
          <View style={[styles.quote, mine ? styles.quoteMine : styles.quoteTheirs]} testID={`reply-quote-${message.uuid}`}>
            <Text variant="caption" weight="semibold" style={mine ? styles.onPrimary : undefined} tone={mine ? undefined : 'primary'}>
              {message.reply_to.sender_name ?? ''}
            </Text>
            <Text variant="caption" numberOfLines={2} style={mine ? styles.onPrimaryMuted : undefined}>
              {message.reply_to.deleted ? t('chat.message.deleted') : message.reply_to.text || t(`chat.preview.${message.reply_to.attachment_kind === 'image' ? 'photo' : message.reply_to.attachment_kind === 'audio' ? 'voice' : 'document'}`)}
            </Text>
          </View>
        ) : null}
        {message.deleted ? (
          <Text variant="body" style={[styles.deleted, mine && styles.onPrimaryMuted]}>
            {t('chat.message.deleted')}
          </Text>
        ) : (
          <>
            {images.map((attachment) => (
              <ImageAttachment key={attachment.uuid} attachment={attachment} />
            ))}
            {audio.map((attachment) => (
              <VoicePlayer key={attachment.uuid} attachment={attachment} mine={mine} />
            ))}
            {documents.map((attachment) => (
              <DocumentChip key={attachment.uuid} attachment={attachment} mine={mine} />
            ))}
            {message.body ? (
              <Text selectable style={mine ? styles.onPrimary : undefined}>
                {message.body}
              </Text>
            ) : null}
          </>
        )}
        <View style={styles.footer}>
          {message.pinned ? <Pin size={11} color={mine ? c.primaryForeground : c.muted} /> : null}
          {message.edited && !message.deleted ? (
            <Text variant="caption" style={mine ? styles.onPrimaryMuted : undefined}>
              {t('chat.message.edited')}
            </Text>
          ) : null}
          <Text variant="caption" style={mine ? styles.onPrimaryMuted : undefined}>
            {bubbleTime(message.created_at, i18n.language)}
          </Text>
          {mine ? <Ticks status={message.status} /> : null}
        </View>
      </Pressable>
      {onReact ? <Reactions reactions={message.reactions} me={me} onToggle={onReact} /> : null}
    </View>
  );
}

/** A message still in the offline queue: "Sending…" or "Not sent" with Retry. */
export function PendingBubble({ item, onRetry, onDiscard }: { item: PendingMessage; onRetry: () => void; onDiscard: () => void }) {
  const { t } = useTranslation();
  const failed = item.state === 'failed';
  const label = item.body || (item.voice ? t('chat.preview.voice') : item.files.length > 0 ? t('chat.preview.files', { count: item.files.length }) : '');
  return (
    <View style={[styles.bubbleRow, styles.rowMine]} testID={`pending-${item.client_message_id}`}>
      <View style={[styles.bubble, styles.mine, failed && styles.failed]}>
        <Text style={styles.onPrimary}>{label}</Text>
        <View style={styles.footer}>
          <Text variant="caption" style={styles.onPrimaryMuted}>
            {failed ? (item.error === 'network' ? t('chat.status.waiting') : t('chat.status.failed')) : t('chat.status.sending')}
          </Text>
          <Ticks status={null} pending={item.state} />
        </View>
      </View>
      {failed ? (
        <View style={styles.pendingActions}>
          {item.error && item.error !== 'network' ? (
            <Text variant="caption" tone="danger" style={styles.flex}>
              {item.error}
            </Text>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.retry')} onPress={onRetry} style={styles.retry} testID={`retry-${item.client_message_id}`}>
            <RotateCcw size={14} color={c.primary} />
            <Text variant="caption" tone="primary" weight="semibold">
              {t('chat.retry')}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.discard')} onPress={onDiscard} style={styles.retry} testID={`discard-${item.client_message_id}`}>
            <Text variant="caption" tone="muted">
              {t('chat.discard')}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  initials: { alignItems: 'center', justifyContent: 'center' },
  onlineDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: c.success,
    borderWidth: 2,
    borderColor: c.surface,
  },
  unread: {
    minWidth: tokens.space.lg - 2,
    height: tokens.space.lg - 2,
    paddingHorizontal: tokens.space.xs + 2,
    borderRadius: tokens.radius.pill,
    backgroundColor: c.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm + 4,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm + 4,
    minHeight: tokens.layout.touchTarget + 28,
  },
  rowPressed: { backgroundColor: c.primarySoft },
  airyRow: { paddingVertical: 0, gap: tokens.space.sm + 6, minHeight: 76 },
  airyText: { alignSelf: 'stretch', justifyContent: 'center', paddingVertical: tokens.space.sm + 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  airyTitle: { fontSize: tokens.fontSize.md + 1, lineHeight: 22 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  rowText: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs + 2 },
  skeletonCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.border },
  skeletonLine: { height: tokens.space.sm + 4, borderRadius: tokens.radius.sm, backgroundColor: c.border },
  day: { alignItems: 'center', paddingVertical: tokens.space.sm },
  dayText: { paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.xxs, borderRadius: tokens.radius.pill, backgroundColor: c.surface, overflow: 'hidden' },
  system: { alignItems: 'center', paddingVertical: tokens.space.xs },
  systemText: { textAlign: 'center', paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.xxs, borderRadius: tokens.radius.pill, backgroundColor: c.lavender, color: c.accentStrong, overflow: 'hidden' },
  typing: { paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.xs },
  bubbleRow: { paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.xxs + 1, gap: tokens.space.xxs },
  rowMine: { alignItems: 'flex-end' },
  rowTheirs: { alignItems: 'flex-start' },
  bubble: { maxWidth: '82%', paddingHorizontal: tokens.space.sm + 4, paddingVertical: tokens.space.sm, borderRadius: tokens.radius.card, gap: tokens.space.xs },
  mine: { backgroundColor: c.primary, borderBottomRightRadius: tokens.radius.sm },
  theirs: { backgroundColor: c.surface, borderBottomLeftRadius: tokens.radius.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, boxShadow: tokens.shadow.card },
  failed: { backgroundColor: c.dangerStrong },
  highlight: { borderWidth: 2, borderColor: c.secondary },
  onPrimary: { color: c.primaryForeground },
  onPrimaryMuted: { color: c.primarySoft },
  deleted: { fontStyle: 'italic', color: c.muted },
  meta: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  quote: { borderLeftWidth: 3, paddingLeft: tokens.space.sm, paddingVertical: tokens.space.xxs, borderRadius: tokens.radius.sm },
  quoteMine: { borderLeftColor: c.primarySoft, backgroundColor: c.primaryHover },
  quoteTheirs: { borderLeftColor: c.primary, backgroundColor: c.surfaceMuted },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: tokens.space.xs },
  image: { width: 220, height: 220, borderRadius: tokens.radius.control, maxWidth: '100%' },
  imagePlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted, padding: tokens.space.sm },
  docChip: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.control, minHeight: tokens.layout.touchTarget },
  docChipMine: { backgroundColor: c.primaryHover },
  docChipTheirs: { backgroundColor: c.surfaceMuted },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: tokens.layout.touchTarget - 12,
    paddingHorizontal: tokens.space.sm,
    borderRadius: tokens.radius.pill,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  reactionMine: { borderColor: c.primary, backgroundColor: c.primarySoft },
  pendingActions: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  retry: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.layout.touchTarget - 12, paddingHorizontal: tokens.space.xs },
}));
