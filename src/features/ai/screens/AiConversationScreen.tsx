import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { MessageSquareText, Pencil, RotateCw, SendHorizontal, Settings2, Square, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Card, EmptyState, Notice, SegmentedControl, TextField, useToast } from '@/components/ui';
import { fieldErrors } from '@/features/auth/formErrors';
import { ConfirmAction, QueryState } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import { AiAvailabilityNotice, AiDisclaimer, ConsentCard, MessageBubble, PendingTurn, needsConsent, questionText } from '../components';
import { actionLabel, aiRequestError, defaultAiLanguage } from '../format';
import { AiLimitationsNotice } from '../grounding';
import { useAiConversation, useAiStatus, useDeleteAiConversation, useSendAiMessage, useUpdateAiConversation, type SendInput } from '../queries';
import { aiRoutes } from '../routes';
import { ConversationContextCard, NewConversationCard, useNewConversationSetup } from '../setup';
import type { AiAction, AiActionParams, AiConversation, AiConversationKind, AiLanguage, AiMessage } from '../types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;
const DEFAULT_MAX_LENGTH = 8000;

type StreamNotice = 'stopped' | 'interrupted';

/** Height of the stack header above the screen (iOS), so the composer clears the keyboard. */
function useKeyboardOffset(): number {
  const insets = useSafeAreaInsets();
  const layout = useDeviceLayout();
  if (Platform.OS !== 'ios') return 0;
  return insets.top + (layout.isTablet ? 50 : layout.isLandscape ? 32 : 44);
}

/**
 * One conversation with the Legal AI assistant (/advocate/settings/ai/:uuid),
 * or a new one (/advocate/settings/ai/new[?case=…|?document=…]: the first
 * question or prepared task creates it). History as bubbles, newest at the
 * bottom; composer at the bottom above the keyboard. Answers stream in as they
 * are written when the server offers it (Phase 10) and can be stopped.
 */
export function AiConversationScreen({ mode }: { mode: 'new' | 'existing' }) {
  const params = useLocalSearchParams<{ uuid: string; case?: string; document?: string; notice?: string }>();
  const uuid = mode === 'existing' ? (params.uuid ?? '') : '';
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const layout = useDeviceLayout();
  const keyboardOffset = useKeyboardOffset();
  const scroller = useRef<ScrollViewInstance>(null);
  const scrolledFor = useRef('');

  const status = useAiStatus();
  const statusData = status.data;
  const detail = useAiConversation(uuid);
  const send = useSendAiMessage(uuid || undefined, { stream: Boolean(statusData?.streaming) });
  const setup = useNewConversationSetup({
    caseParam: mode === 'new' ? (params.case ?? '') : '',
    documentParam: mode === 'new' ? (params.document ?? '') : '',
    language: defaultAiLanguage(i18n.language),
  });
  const [draft, setDraft] = useState('');
  const [streamNotice, setStreamNotice] = useState<StreamNotice | null>(params.notice === 'stopped' || params.notice === 'interrupted' ? params.notice : null);

  const conversation = detail.data?.conversation;
  const messages = detail.data?.messages ?? [];
  const kind: AiConversationKind = conversation?.kind ?? (uuid ? 'general' : setup.kind);
  const maxLength = statusData?.max_message_length ?? DEFAULT_MAX_LENGTH;
  // Without a status (still loading or failed) the API decides. General questions need the assistant;
  // case and document questions need the local AI model (case data never goes to external providers).
  const blocked = Boolean(statusData && (kind === 'general' ? !statusData.available : !statusData.case_ai_available));
  const sendError = aiRequestError(send.error, t, i18n.language);
  const last = messages.at(-1);
  const retryInput = last && last.role === 'assistant' && last.status === 'failed' ? previousQuestion(messages, messages.length - 1) : null;
  const lawMode = !uuid && setup.mode === 'law';

  const submit = (input: SendInput, fromDraft: boolean) => {
    const content = input.content?.trim();
    if ((!content && !input.action) || send.isPending || blocked) return;
    if (!uuid && !setup.ready) return;
    const full: SendInput = uuid ? { ...input, content } : { ...setup.base(), ...input, content };
    if (fromDraft) setDraft('');
    setStreamNotice(null);
    const keepDraft = () => {
      if (fromDraft && content) setDraft((current) => (current === '' ? content : current));
    };
    send.mutate(full, {
      onSuccess: (result) => {
        const interrupted = result.interrupted;
        const target = result.turn?.conversation.uuid ?? interrupted?.conversation ?? null;
        const notice: StreamNotice | undefined = interrupted ? (interrupted.reason === 'stopped' ? 'stopped' : 'interrupted') : undefined;
        if (!uuid && target) {
          router.replace(aiRoutes.conversation(target, notice));
          return;
        }
        if (notice) setStreamNotice(notice);
        // Stopped before the server accepted it: nothing was stored, keep the question.
        if (interrupted && !interrupted.conversation) keepDraft();
      },
      // Keep the question so it can be sent again (limits, consent, network).
      onError: keepDraft,
    });
  };
  const runAction = (action: AiAction, actionParams?: AiActionParams) => submit({ action, params: actionParams }, false);

  const title = conversation?.title ?? t('ai.conversation.newTitle');
  const pendingInput = send.isPending ? send.variables : undefined;
  const pendingText = send.live?.question
    ? questionText(send.live.question, t)
    : pendingInput
      ? pendingInput.content || (pendingInput.action ? actionLabel(pendingInput.action, pendingInput.params, t) : '')
      : undefined;
  const pendingAction = pendingInput?.action;
  const streaming = send.isPending && send.live !== null;
  const scrollMarker = `${messages.length}:${pendingText ? 'pending' : 'idle'}:${send.live?.text.length ?? 0}`;
  const placeholder = t(kind === 'case' ? 'ai.composer.placeholderCase' : kind === 'document' ? 'ai.composer.placeholderDocument' : 'ai.composer.placeholder');

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={keyboardOffset}>
        <ScrollView
          ref={scroller}
          style={styles.flex}
          contentContainerStyle={[styles.scroll, { padding: layout.isTablet ? tokens.space.lg : tokens.space.md }]}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            // Newest message into view when messages arrive (not when the options panel opens).
            if (scrolledFor.current === scrollMarker) return;
            scrolledFor.current = scrollMarker;
            scroller.current?.scrollToEnd({ animated: true });
          }}
          testID="ai-conversation"
        >
          <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
            {uuid && !conversation ? <QueryState isPending={detail.isPending} isError={detail.isError} error={detail.error} retrying={detail.isFetching} skeleton="detail" onRetry={() => void detail.refetch()} /> : null}

            {conversation ? (
              <>
                <ConversationOptions conversation={conversation} />
                <ConversationContextCard
                  conversation={conversation}
                  status={statusData}
                  blocked={blocked}
                  pending={send.isPending}
                  pendingAction={pendingAction}
                  onAction={(action) => runAction(action)}
                />
              </>
            ) : uuid ? null : (
              <NewConversationCard setup={setup} status={statusData} blocked={blocked} pending={send.isPending} pendingAction={pendingAction} onAction={runAction} />
            )}

            {statusData && kind === 'general' ? <AiAvailabilityNotice status={statusData} /> : null}
            {kind === 'general' && needsConsent(statusData) && statusData ? <ConsentCard status={statusData} /> : null}

            {!uuid && kind === 'general' && !lawMode && messages.length === 0 && !pendingText ? (
              <Card padding="lg">
                <EmptyState icon={MessageSquareText} title={t('ai.conversation.emptyTitle')} description={t('ai.conversation.emptyDescription')} />
                <AiDisclaimer />
              </Card>
            ) : null}
            {uuid || pendingText || kind !== 'general' ? <AiLimitationsNotice /> : null}

            {messages.map((message, index) => (
              <MessageBubble
                key={message.uuid}
                message={message}
                onRetry={index === messages.length - 1 && retryInput && !send.isPending && !blocked ? () => submit(retryInput, false) : undefined}
              />
            ))}
            {pendingText !== undefined ? <PendingTurn content={pendingText} liveText={send.live?.text} sourceCount={send.live?.sources.length ?? 0} /> : null}

            {streamNotice ? (
              <View style={styles.streamNotice} testID="ai-stream-notice">
                <Notice tone="info" message={t(`ai.stream.${streamNotice}`)} />
                {uuid ? (
                  <Button title={t('ai.stream.reload')} variant="secondary" size="sm" icon={RotateCw} onPress={() => void detail.refetch()} style={styles.alignStart} testID="ai-stream-reload" />
                ) : null}
              </View>
            ) : null}
          </View>
        </ScrollView>

        {lawMode ? null : (
          <View style={styles.composerBar}>
            <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
              {sendError ? <Notice tone="danger" message={sendError} testID="ai-send-error" /> : null}
              <Composer
                value={draft}
                onChange={setDraft}
                maxLength={maxLength}
                placeholder={placeholder}
                disabled={blocked || (Boolean(uuid) && !conversation) || (!uuid && !setup.ready)}
                sending={send.isPending}
                onSend={() => submit({ content: draft }, true)}
                onStop={streaming ? send.stop : undefined}
              />
            </View>
          </View>
        )}
        {lawMode && sendError ? (
          <View style={styles.composerBar}>
            <View style={[styles.column, { maxWidth: layout.contentMaxWidth }]}>
              <Notice tone="danger" message={sendError} testID="ai-send-error" />
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The user's question (or prepared task) before the message at `index`: what "Try again" sends. */
function previousQuestion(messages: AiMessage[], index: number): SendInput | null {
  for (let i = index - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.role !== 'user') continue;
    if (message.content) return { content: message.content };
    if (message.action) return { action: message.action, ...(message.params ? { params: message.params } : {}) };
  }
  return null;
}

function Composer({
  value,
  onChange,
  maxLength,
  placeholder,
  disabled,
  sending,
  onSend,
  onStop,
}: {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder: string;
  disabled: boolean;
  sending: boolean;
  onSend: () => void;
  /** While an answer streams in: the send button becomes "Stop". */
  onStop?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [focused, setFocused] = useState(false);
  const empty = value.trim() === '';
  const nearLimit = value.length >= maxLength * 0.9;

  return (
    <View style={styles.composer}>
      <View style={styles.composerRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          multiline
          maxLength={maxLength}
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          accessibilityLabel={t('ai.composer.label')}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            { borderColor: focused ? c.primary : c.border, fontFamily: fontFamilyFor('regular', i18n.language) },
            disabled && styles.inputDisabled,
          ]}
          testID="ai-composer"
        />
        {onStop ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ai.composer.stop')}
            onPress={onStop}
            style={({ pressed }) => [styles.send, styles.stop, pressed && styles.stopPressed]}
            testID="ai-stop"
          >
            <Square size={18} color={c.dangerStrong} fill={c.dangerStrong} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ai.composer.send')}
            accessibilityState={{ disabled: disabled || empty || sending, busy: sending }}
            disabled={disabled || empty || sending}
            onPress={onSend}
            style={({ pressed }) => [
              styles.send,
              { backgroundColor: pressed ? c.primaryHover : c.primary, opacity: disabled || empty || sending ? 0.55 : 1 },
            ]}
            testID="ai-send"
          >
            <SendHorizontal size={20} color={c.primaryForeground} />
          </Pressable>
        )}
      </View>
      {nearLimit ? (
        <Text variant="caption" tone={value.length >= maxLength ? 'danger' : 'muted'}>
          {t('ai.composer.length', { count: value.length, max: maxLength })}
        </Text>
      ) : null}
    </View>
  );
}

/** Answer language (PATCH), rename and delete for a saved conversation. */
function ConversationOptions({ conversation }: { conversation: AiConversation }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const update = useUpdateAiConversation(conversation.uuid);
  const remove = useDeleteAiConversation(conversation.uuid);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(conversation.title);
  const errors = fieldErrors(update.error);
  const error = errors.title ? null : aiRequestError(update.error ?? remove.error, t, i18n.language);

  return (
    <Card padding="lg" testID="ai-conversation-options">
      <SegmentedControl<AiLanguage>
        label={t('ai.conversation.language')}
        value={update.isPending && update.variables?.language ? update.variables.language : conversation.language}
        onChange={(language) => {
          if (language !== conversation.language) update.mutate({ language });
        }}
        options={[
          { value: 'en', label: t('ai.languages.en') },
          { value: 'hi', label: t('ai.languages.hi') },
        ]}
        testID="ai-language"
      />
      {error ? <Notice tone="danger" message={error} /> : null}
      <Button
        title={open ? t('ai.conversation.hideOptions') : t('ai.conversation.options')}
        variant="ghost"
        size="sm"
        icon={Settings2}
        onPress={() => {
          setTitle(conversation.title);
          setOpen(!open);
        }}
        style={styles.alignStart}
        testID="ai-options-toggle"
      />
      {open ? (
        <View style={styles.options}>
          <TextField label={t('ai.conversation.titleLabel')} value={title} onChangeText={setTitle} maxLength={120} error={errors.title} testID="ai-title-input" />
          <View style={styles.actions}>
            <Button
              title={t('ai.conversation.rename')}
              icon={Pencil}
              size="sm"
              disabled={title.trim() === '' || title.trim() === conversation.title}
              loading={update.isPending && Boolean(update.variables?.title)}
              onPress={() => update.mutate({ title: title.trim() }, { onSuccess: () => setOpen(false) })}
              testID="ai-rename"
            />
            <ConfirmAction
              label={t('ai.conversation.delete')}
              question={t('ai.conversation.deleteQuestion')}
              confirmLabel={t('ai.conversation.deleteConfirm')}
              variant="danger"
              icon={Trash2}
              pending={remove.isPending}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => { toast.show({ message: t('ux.toast.deleted'), tone: 'success' }); router.replace(aiRoutes.home); } })}
            />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', gap: tokens.space.md },
  alignStart: { alignSelf: 'flex-start' },
  options: { gap: tokens.space.sm + 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: tokens.space.sm },
  composerBar: {
    alignItems: 'center',
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
    backgroundColor: c.surface,
  },
  composer: { gap: tokens.space.xs },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.sm },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: tokens.layout.controlHeight,
    maxHeight: tokens.layout.controlHeight * 4,
    paddingHorizontal: tokens.space.sm + 4,
    paddingTop: tokens.space.sm + 2,
    paddingBottom: tokens.space.sm + 2,
    borderWidth: 1,
    borderRadius: tokens.radius.control,
    backgroundColor: c.surface,
    color: c.foreground,
    fontSize: tokens.fontSize.md,
    textAlignVertical: 'top',
  },
  inputDisabled: { backgroundColor: c.surfaceMuted },
  stop: { backgroundColor: c.dangerSoft, borderWidth: 1, borderColor: c.danger },
  stopPressed: { opacity: 0.7 },
  streamNotice: { gap: tokens.space.sm },
  send: {
    width: tokens.layout.touchTarget,
    height: tokens.layout.touchTarget,
    borderRadius: tokens.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
