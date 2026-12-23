import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUp, EllipsisVertical, History, MessageSquareText, Pencil, Plus, RotateCw, Square, Trash2 } from 'lucide-react-native';
import { Fragment, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { BottomSheet, Button, Notice, SegmentedControl, TextField, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/context';
import { fieldErrors } from '@/features/auth/formErrors';
import { ConfirmAction, QueryState } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import { AI_SUGGESTIONS, AiAvailabilityNotice, AiAvatar, AiDisclaimer, ChatPill, ConsentCard, MessageBubble, PendingTurn, aiDayKey, aiDayLabel, needsConsent, questionText } from '../components';
import { actionLabel, aiRequestError, DEFAULT_AI_LANGUAGE } from '../format';
import { AiLimitationsNotice } from '../grounding';
import { useAiConversation, useAiStatus, useDeleteAiConversation, useSendAiMessage, useUpdateAiConversation, type SendInput } from '../queries';
import { aiRoutes } from '../routes';
import { ConversationContextCard, NewConversationCard, SetupSheet, useNewConversationSetup } from '../setup';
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
 * One conversation with the Legal AI assistant (/advocate/ai/:uuid), or a new one (/advocate/ai, or
 * /advocate/ai/new[?case=…|?document=…]: the first question or prepared task creates it). Laid out like a
 * messaging app's assistant (2026-12-23): the assistant in the header with the history button, a greeting with
 * suggested questions, bubbles with the time and day pills, and a "+" beside the composer for case, document
 * and law-section questions. Answers stream in as they are written when the server offers it (Phase 10) and
 * can be stopped.
 */
export function AiConversationScreen({ mode }: { mode: 'new' | 'existing' }) {
  const params = useLocalSearchParams<{ uuid: string; case?: string; document?: string; notice?: string; mode?: string; prompt?: string }>();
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
    modeParam: mode === 'new' ? (params.mode ?? '') : '',
    language: DEFAULT_AI_LANGUAGE,
  });
  // A suggested question from the AI home waits in the composer.
  const [draft, setDraft] = useState(mode === 'new' ? (params.prompt ?? '') : '');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const { user } = useAuth();
  const firstName = user?.name?.trim().split(/\s+/)[0] ?? '';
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

  const subtitle = conversation?.title ?? t('ai.header.subtitle');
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
      <Stack.Screen
        options={{
          title: t('ai.header.name'),
          headerTitle: () => <AssistantTitle subtitle={subtitle} />,
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('ai.history.title')}
                onPress={() => router.push(aiRoutes.history)}
                hitSlop={6}
                style={({ pressed }) => [styles.headerButton, pressed && styles.headerButtonPressed]}
                testID="ai-history-button"
              >
                <History size={21} color={c.foreground} />
              </Pressable>
              {conversation ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('ai.conversation.options')}
                  onPress={() => setOptionsOpen(true)}
                  hitSlop={6}
                  style={({ pressed }) => [styles.headerButton, pressed && styles.headerButtonPressed]}
                  testID="ai-options-toggle"
                >
                  <EllipsisVertical size={21} color={c.foreground} />
                </Pressable>
              ) : null}
            </View>
          ),
        }}
      />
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

            {!uuid && kind === 'general' && !lawMode && messages.length === 0 && !pendingText ? (
              <View style={styles.welcome} testID="ai-welcome">
                <AiAvatar size={76} />
                <Text variant="title" style={styles.center}>
                  {firstName ? t('ai.conversation.greeting', { name: firstName }) : t('ai.conversation.greetingNoName')}
                </Text>
                {blocked ? null : (
                  <View style={styles.suggestions}>
                    {AI_SUGGESTIONS.map((key) => {
                      const prompt = t(`ai.suggestions.${key}`);
                      return (
                        <Pressable
                          key={key}
                          accessibilityRole="button"
                          accessibilityLabel={prompt}
                          onPress={() => setDraft(prompt)}
                          style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
                          testID={`ai-suggestion-${key}`}
                        >
                          <MessageSquareText size={20} color={c.primary} />
                          <Text weight="medium" style={styles.flexText}>
                            {prompt}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                <AiDisclaimer centered />
              </View>
            ) : null}
            {conversation ? (
              <>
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

            {uuid || pendingText || kind !== 'general' ? <AiLimitationsNotice /> : null}

            {messages.map((message, index) => {
              const day = message.created_at ? aiDayKey(message.created_at) : '';
              const newDay = day !== '' && (index === 0 || (messages[index - 1].created_at ? aiDayKey(messages[index - 1].created_at!) : '') !== day);
              return (
                <Fragment key={message.uuid}>
                  {newDay && message.created_at ? <ChatPill label={aiDayLabel(message.created_at, t, i18n.language)} testID={`ai-day-${day}`} /> : null}
                  <MessageBubble
                    message={message}
                    onRetry={index === messages.length - 1 && retryInput && !send.isPending && !blocked ? () => submit(retryInput, false) : undefined}
                  />
                </Fragment>
              );
            })}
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
                onAttach={uuid ? undefined : () => setSetupOpen(true)}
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
      {conversation ? <ConversationOptions conversation={conversation} open={optionsOpen} onClose={() => setOptionsOpen(false)} /> : null}
      {uuid ? null : <SetupSheet setup={setup} status={statusData} open={setupOpen} onClose={() => setSetupOpen(false)} />}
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

/** The assistant in the header: its avatar, name and what this chat is (2026-12-23). */
function AssistantTitle({ subtitle }: { subtitle: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.assistant} testID="ai-header">
      <AiAvatar size={36} />
      <View style={styles.assistantText}>
        <Text weight="bold" numberOfLines={1}>
          {t('ai.header.name')}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

function Composer({
  onAttach,
  value,
  onChange,
  maxLength,
  placeholder,
  disabled,
  sending,
  onSend,
  onStop,
}: {
  /** New chats: "+" opens what the question is about (case, document, law section) and the language. */
  onAttach?: () => void;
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
      <View style={styles.composerLine}>
        {onAttach ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ai.composer.attach')}
            onPress={onAttach}
            hitSlop={4}
            style={({ pressed }) => [styles.attach, pressed && styles.headerButtonPressed]}
            testID="ai-attach"
          >
            <Plus size={24} color={c.foreground} />
          </Pressable>
        ) : null}
        <View style={[styles.composerRow, focused && styles.composerFocused, disabled && styles.inputDisabled]}>
          <TextInput
            value={value}
            onChangeText={onChange}
            multiline
            numberOfLines={1}
            maxLength={maxLength}
            editable={!disabled}
            placeholder={placeholder}
            placeholderTextColor={c.muted}
            accessibilityLabel={t('ai.composer.label')}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[styles.input, { fontFamily: fontFamilyFor('regular', i18n.language) }]}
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
              <ArrowUp size={20} color={c.primaryForeground} />
            </Pressable>
          )}
        </View>
      </View>
      {nearLimit ? (
        <Text variant="caption" tone={value.length >= maxLength ? 'danger' : 'muted'}>
          {t('ai.composer.length', { count: value.length, max: maxLength })}
        </Text>
      ) : null}
    </View>
  );
}

/** Answer language (PATCH), rename and delete for a saved conversation: a sheet from the header's "⋮" button. */
function ConversationOptions({ conversation, open, onClose }: { conversation: AiConversation; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const update = useUpdateAiConversation(conversation.uuid);
  const remove = useDeleteAiConversation(conversation.uuid);
  const [title, setTitle] = useState(conversation.title);
  const [openedFor, setOpenedFor] = useState(false);
  const errors = fieldErrors(update.error);
  const error = errors.title ? null : aiRequestError(update.error ?? remove.error, t, i18n.language);
  // Each opening starts from the saved title.
  if (open !== openedFor) {
    setOpenedFor(open);
    if (open) setTitle(conversation.title);
  }

  return (
    <BottomSheet visible={open} onClose={onClose} title={t('ai.conversation.options')} testID="ai-conversation-options">
      <View style={styles.options}>
        <View style={styles.field}>
          <Text variant="label">{t('ai.conversation.language')}</Text>
          <SegmentedControl<AiLanguage>
            label={t('ai.conversation.language')}
            value={update.isPending && update.variables?.language ? update.variables.language : conversation.language}
            onChange={(language) => {
              if (language !== conversation.language) update.mutate({ language });
            }}
            options={[
              { value: 'auto', label: t('ai.languages.auto') },
              { value: 'en', label: t('ai.languages.en') },
              { value: 'hi', label: t('ai.languages.hi') },
            ]}
            testID="ai-language"
          />
        </View>
        <TextField label={t('ai.conversation.titleLabel')} value={title} onChangeText={setTitle} maxLength={120} error={errors.title} testID="ai-title-input" />
        {error ? <Notice tone="danger" message={error} /> : null}
        <View style={styles.actions}>
          <Button
            title={t('ai.conversation.rename')}
            icon={Pencil}
            variant="secondary"
            disabled={title.trim() === '' || title.trim() === conversation.title}
            loading={update.isPending && Boolean(update.variables?.title)}
            onPress={() => update.mutate({ title: title.trim() }, { onSuccess: onClose })}
            testID="ai-rename"
          />
          <ConfirmAction
            label={t('ai.conversation.delete')}
            question={t('ai.conversation.deleteQuestion')}
            confirmLabel={t('ai.conversation.deleteConfirm')}
            variant="danger"
            icon={Trash2}
            pending={remove.isPending}
            onConfirm={() =>
              remove.mutate(undefined, {
                onSuccess: () => {
                  onClose();
                  toast.show({ message: t('ux.toast.deleted'), tone: 'success' });
                  router.replace(aiRoutes.home);
                },
              })
            }
          />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', flexGrow: 1, gap: tokens.space.md },
  alignStart: { alignSelf: 'flex-start' },
  options: { gap: tokens.space.md },
  field: { gap: tokens.space.xs + 2 },
  center: { textAlign: 'center' },
  flexText: { flex: 1, minWidth: 0 },
  headerButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xxs },
  assistant: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 2, maxWidth: 240 },
  assistantText: { flexShrink: 1, minWidth: 0 },
  composerLine: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.sm },
  attach: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  headerButtonPressed: { backgroundColor: c.primarySoft },
  // The greeting sits in the middle of an empty chat; the suggestions are cards under it.
  welcome: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: tokens.space.md, paddingVertical: tokens.space.lg },
  suggestions: { alignSelf: 'stretch', gap: tokens.space.sm + 2, marginTop: tokens.space.sm },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md - 2,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.md,
    borderRadius: tokens.radius.card,
    backgroundColor: c.surface,
    boxShadow: tokens.shadow.card,
  },
  suggestionPressed: { backgroundColor: c.primarySoft },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: tokens.space.sm },
  composerBar: {
    alignItems: 'center',
    paddingHorizontal: tokens.space.sm + 4,
    paddingVertical: tokens.space.sm,
    backgroundColor: c.background,
  },
  composer: { gap: tokens.space.xs },
  composerRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: tokens.space.xs,
    padding: tokens.space.xs,
    paddingLeft: tokens.space.md,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  composerFocused: { borderColor: c.primary },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    maxHeight: tokens.layout.controlHeight * 4,
    paddingTop: tokens.space.sm + 2,
    paddingBottom: tokens.space.sm + 2,
    color: c.foreground,
    fontSize: tokens.fontSize.md,
    textAlignVertical: 'top',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  inputDisabled: { opacity: 0.6 },
  stop: { backgroundColor: c.dangerSoft, borderWidth: 1, borderColor: c.danger },
  stopPressed: { opacity: 0.7 },
  streamNotice: { gap: tokens.space.sm },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
