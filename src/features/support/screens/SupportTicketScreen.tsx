/**
 * More → Support → a ticket (Phase 16): the conversation with support (my messages and support's answers, with files),
 * a reply while the ticket is open, reopening within the allowed days after it was resolved, and one rating afterwards.
 */
import { Stack, useLocalSearchParams } from 'expo-router';
import { RotateCcw, Send, Star } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Badge, Button, Card, Notice, TextField, useToast } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import type { PickedFile } from '@/features/documents/types';
import { ChoiceChips, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { apiErrorText } from '@/lib/api/errorText';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { AttachmentButton, AttachmentPicker, TicketStatusBadge } from '../components';
import { useRateTicket, useReopenTicket, useReplyTicket, useSupportOptions, useTicket } from '../queries';
import { DEFAULT_SUPPORT_OPTIONS, SUPPORT_ERRORS, type TicketDetail, type TicketMessage } from '../types';

const SCORES = ['1', '2', '3', '4', '5'] as const;

export function SupportTicketScreen() {
  const { t } = useTranslation();
  const { uuid: raw } = useLocalSearchParams<{ uuid?: string }>();
  const uuid = String(raw ?? '');
  const query = useTicket(uuid);
  const ticket = query.data;

  return (
    <Screen testID="support-ticket-screen" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: ticket ? ticket.number : t('support.ticketTitle') }} />
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      {ticket ? <TicketView key={ticket.uuid} ticket={ticket} /> : null}
    </Screen>
  );
}

function TicketView({ ticket }: { ticket: TicketDetail }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Card padding="lg" style={styles.gap} testID="ticket-summary">
        <Text variant="heading" accessibilityRole="header">
          {ticket.subject}
        </Text>
        <View style={s.wrapRow}>
          <TicketStatusBadge status={ticket.status} />
          <Badge label={t(`support.categories.${ticket.category}`)} />
        </View>
        <Text variant="caption">
          {[ticket.number, ticket.created_at ? t('support.opened', { date: formatDateTime(ticket.created_at, i18n.language) }) : null].filter(Boolean).join(' · ')}
        </Text>
      </Card>

      <Section title={t('support.conversation')} testID="ticket-messages">
        <View style={styles.gap}>
          {ticket.messages.map((message) => (
            <MessageBubble key={message.uuid} message={message} />
          ))}
        </View>
      </Section>

      {ticket.can_reply ? <ReplyForm ticket={ticket} /> : <FinishedPanel ticket={ticket} />}
      {ticket.can_rate ? <RatingForm ticket={ticket} /> : null}
      {ticket.rating ? (
        <Card style={styles.gap} testID="ticket-rating">
          <Text variant="label">{t('support.rating.yours', { score: ticket.rating.score })}</Text>
          {ticket.rating.comment ? <Text variant="small">{ticket.rating.comment}</Text> : null}
        </Card>
      ) : null}
    </>
  );
}

function MessageBubble({ message }: { message: TicketMessage }) {
  const { t, i18n } = useTranslation();
  const mine = message.author === 'you';
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]} testID={`ticket-message-${message.uuid}`}>
      <Text variant="label" weight="semibold">
        {mine ? t('support.author.you') : t('support.author.support')}
      </Text>
      <Text>{message.body}</Text>
      {message.attachments.map((attachment) => (
        <AttachmentButton key={attachment.uuid} attachment={attachment} />
      ))}
      {message.created_at ? <Text variant="caption">{formatDateTime(message.created_at, i18n.language)}</Text> : null}
    </View>
  );
}

function ReplyForm({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation();
  const toast = useToast();
  const options = useSupportOptions().data ?? DEFAULT_SUPPORT_OPTIONS;
  const reply = useReplyTicket(ticket.uuid);
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const failure = apiErrorText(reply.error, t, 'support', SUPPORT_ERRORS);
  const send = () => {
    if (!message.trim()) return;
    reply.mutate(
      { message: message.trim(), files },
      {
        onSuccess: () => {
          setMessage('');
          setFiles([]);
          toast.show({ message: t('support.replied'), tone: 'success' });
        },
      },
    );
  };
  return (
    <Section title={t('support.reply')} testID="ticket-reply">
      {ticket.status === 'waiting_for_user' ? <Notice tone="warning" message={t('support.waitingForYou')} /> : null}
      <TextField label={t('support.message')} value={message} onChangeText={setMessage} multiline maxLength={5000} style={s.multiline} testID="reply-message" />
      <AttachmentPicker files={files} onChange={setFiles} max={options.max_files} maxMb={options.max_upload_mb} testID="reply-files" />
      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="reply-error" />
        </View>
      ) : null}
      <Button title={t('support.sendReply')} icon={Send} loading={reply.isPending} disabled={!message.trim()} onPress={send} testID="send-reply" />
    </Section>
  );
}

/** Resolved or closed: reopen within the allowed days (with an optional message), otherwise a new ticket is needed. */
function FinishedPanel({ ticket }: { ticket: TicketDetail }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const reopen = useReopenTicket(ticket.uuid);
  const [message, setMessage] = useState('');
  const failure = apiErrorText(reopen.error, t, 'support', SUPPORT_ERRORS);
  return (
    <Section title={t('support.finishedTitle')} testID="ticket-finished">
      <Text variant="small">{t('support.finished')}</Text>
      {ticket.can_reopen ? (
        <>
          {ticket.reopen_until ? <Text variant="caption">{t('support.reopenUntil', { date: formatDateTime(ticket.reopen_until, i18n.language) })}</Text> : null}
          <TextField label={t('support.reopenMessage')} value={message} onChangeText={setMessage} multiline maxLength={5000} style={s.multiline} testID="reopen-message" />
        </>
      ) : (
        <Notice message={t('support.reopenClosed')} testID="reopen-closed" />
      )}
      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="reopen-error" />
        </View>
      ) : null}
      {ticket.can_reopen ? (
        <Button
          title={t('support.reopen')}
          icon={RotateCcw}
          variant="secondary"
          loading={reopen.isPending}
          onPress={() => reopen.mutate(message, { onSuccess: () => toast.show({ message: t('support.reopened'), tone: 'success' }) })}
          testID="reopen-ticket"
        />
      ) : null}
    </Section>
  );
}

function RatingForm({ ticket }: { ticket: TicketDetail }) {
  const { t } = useTranslation();
  const toast = useToast();
  const rate = useRateTicket(ticket.uuid);
  const [score, setScore] = useState<(typeof SCORES)[number] | ''>('');
  const [comment, setComment] = useState('');
  const failure = apiErrorText(rate.error, t, 'support', SUPPORT_ERRORS);
  return (
    <Section title={t('support.rating.title')} description={t('support.rating.description')} testID="ticket-rate">
      <ChoiceChips<(typeof SCORES)[number] | ''>
        label={t('support.rating.score')}
        value={score}
        onChange={setScore}
        options={SCORES.map((value) => ({ value, label: t(`support.rating.scores.${value}`) }))}
        testID="rating-score"
      />
      <TextField label={t('support.rating.comment')} value={comment} onChangeText={setComment} multiline maxLength={1000} testID="rating-comment" />
      {failure ? (
        <View accessibilityLiveRegion="assertive">
          <Notice tone="danger" message={failure} testID="rating-error" />
        </View>
      ) : null}
      <Button
        title={t('support.rating.submit')}
        icon={Star}
        disabled={score === ''}
        loading={rate.isPending}
        onPress={() => score !== '' && rate.mutate({ score: Number(score), comment }, { onSuccess: () => toast.show({ message: t('support.rating.thanks'), tone: 'success' }) })}
        testID="submit-rating"
      />
    </Section>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    gap: { gap: tokens.space.sm },
    bubble: { gap: tokens.space.xs, padding: tokens.space.sm + 4, borderRadius: tokens.radius.card, maxWidth: '92%' },
    mine: { alignSelf: 'flex-end', backgroundColor: tokens.color.primarySoft },
    theirs: { alignSelf: 'flex-start', backgroundColor: tokens.color.surfaceMuted },
  }),
);
