/**
 * Message composer (Phase 14): text, attachments (photos and documents through `files.ts`),
 * voice recording, reply and edit bars. Sending goes through the offline queue.
 */
import { FileText, ImageIcon, Mic, Paperclip, Pencil, Reply, Send, Trash2, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Notice } from '@/components/ui';
import { pickDocuments, pickImages, splitByUploadLimit } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { tooLargeMessage, UploadLimitHint, useUploadLimitMb } from '@/features/system/uploadLimits';
import { scaled, useFontScale } from '@/lib/fontScale';
import { fontFamilyFor } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import { formatDuration } from './format';
import { Sheet } from './sheets';
import type { ReplyRef } from './types';
import { useVoiceRecorder } from './voice';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

function IconButton({ icon: Icon, label, onPress, disabled, primary, testID }: { icon: typeof Send; label: string; onPress: () => void; disabled?: boolean; primary?: boolean; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconButton,
        primary && styles.primaryButton,
        pressed && (primary ? styles.primaryPressed : styles.pressed),
        disabled && styles.disabled,
      ]}
      testID={testID}
    >
      <Icon size={20} color={primary ? c.primaryForeground : c.primary} />
    </Pressable>
  );
}

export interface ComposerSubmit {
  body: string;
  files: PickedFile[];
  voice?: { file: PickedFile; duration: number };
}

export function Composer({
  maxLength,
  maxFiles,
  maxMb,
  voiceMaxSeconds,
  replyTo,
  onCancelReply,
  editing,
  onCancelEdit,
  onSubmit,
  onTyping,
  saving,
}: {
  maxLength: number;
  maxFiles: number;
  /** The chat's own file limit (chat settings); `config.app.uploads.chat` comes first (Phase 19). */
  maxMb?: number | null;
  voiceMaxSeconds: number;
  replyTo: ReplyRef | null;
  onCancelReply: () => void;
  editing: { uuid: string; body: string } | null;
  onCancelEdit: () => void;
  onSubmit: (input: ComposerSubmit) => void;
  onTyping: () => void;
  saving?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const scale = useFontScale();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const limitMb = useUploadLimitMb('chat', maxMb);

  // Start editing: put the message text into the box once.
  if (editing && editKey !== editing.uuid) {
    setEditKey(editing.uuid);
    setText(editing.body);
  }
  if (!editing && editKey !== null) {
    setEditKey(null);
    setText('');
  }

  // At the limit, the recording is sent as it is.
  const atLimit = useRef<() => void>(() => undefined);
  const onLimit = useCallback(() => atLimit.current(), []);
  const recorder = useVoiceRecorder(voiceMaxSeconds, onLimit);
  const recording = recorder.phase === 'recording';
  const { finish } = recorder;

  const sendVoice = useCallback(async () => {
    const result = await finish();
    if (result) onSubmit({ body: '', files: [], voice: result });
  }, [finish, onSubmit]);
  useEffect(() => {
    atLimit.current = () => void sendVoice();
  }, [sendVoice]);

  const submit = () => {
    const body = text.trim();
    if (editing) {
      if (body !== '') onSubmit({ body, files: [] });
      return;
    }
    if (body === '' && files.length === 0) return;
    onSubmit({ body, files });
    setText('');
    setFiles([]);
  };

  const addFiles = (picked: PickedFile[]) => {
    setNotice(null);
    // Phase 19 (D6): a file over the upload limit is refused here with a message (the server still decides).
    const { accepted, tooLarge } = splitByUploadLimit(picked, limitMb);
    const room = Math.max(0, maxFiles - files.length);
    if (accepted.length > room) setNotice(t('chat.composer.tooManyFiles', { count: maxFiles }));
    else if (tooLarge.length > 0) setNotice(tooLargeMessage(tooLarge, limitMb, t));
    setFiles((current) => [...current, ...accepted.slice(0, room)]);
  };

  const canSend = editing ? text.trim() !== '' : text.trim() !== '' || files.length > 0;

  return (
    <View style={styles.wrap} testID="composer">
      {replyTo && !editing ? (
        <View style={styles.bar} testID="reply-bar">
          <Reply size={16} color={c.primary} />
          <View style={styles.flex}>
            <Text variant="caption" weight="semibold" tone="primary">
              {t('chat.composer.replyingTo', { name: replyTo.sender_name ?? '' })}
            </Text>
            <Text variant="caption" numberOfLines={1}>
              {replyTo.text ?? ''}
            </Text>
          </View>
          <IconButton icon={X} label={t('chat.composer.cancelReply')} onPress={onCancelReply} testID="cancel-reply" />
        </View>
      ) : null}
      {editing ? (
        <View style={styles.bar} testID="edit-bar">
          <Pencil size={16} color={c.primary} />
          <Text variant="caption" weight="semibold" tone="primary" style={styles.flex}>
            {t('chat.composer.editing')}
          </Text>
          <IconButton icon={X} label={t('chat.composer.cancelEdit')} onPress={onCancelEdit} testID="cancel-edit" />
        </View>
      ) : null}
      {files.length > 0 ? (
        <View style={styles.files}>
          {files.map((file, index) => (
            <View key={`${file.uri}-${index}`} style={styles.fileChip}>
              {file.mimeType.startsWith('image/') ? <ImageIcon size={14} color={c.primary} /> : <FileText size={14} color={c.primary} />}
              <Text variant="caption" numberOfLines={1} style={styles.fileName}>
                {file.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('chat.composer.removeFile', { name: file.name })}
                onPress={() => setFiles((current) => current.filter((_, i) => i !== index))}
                hitSlop={8}
              >
                <X size={14} color={c.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {notice ? <Notice tone="warning" message={notice} testID="composer-notice" /> : null}
      {recorder.phase === 'denied' ? <Notice tone="warning" message={t('chat.voice.permission')} testID="mic-denied" /> : null}
      {recorder.phase === 'error' ? <Notice tone="danger" message={t('chat.voice.recordFailed')} /> : null}

      {recording ? (
        <View style={styles.row} testID="recording">
          <IconButton icon={Trash2} label={t('chat.voice.cancel')} onPress={() => void recorder.cancel()} testID="voice-cancel" />
          <View style={styles.recording} accessibilityLiveRegion="polite">
            <View style={styles.dot} />
            <Text weight="medium">{formatDuration(recorder.seconds)}</Text>
            <Text variant="caption">{t('chat.voice.limit', { time: formatDuration(voiceMaxSeconds) })}</Text>
          </View>
          <IconButton icon={Send} label={t('chat.voice.send')} onPress={() => void sendVoice()} primary testID="voice-send" />
        </View>
      ) : (
        <View style={styles.row}>
          {editing ? null : <IconButton icon={Paperclip} label={t('chat.composer.attach')} onPress={() => setPicking(true)} disabled={files.length >= maxFiles} testID="attach" />}
          <TextInput
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (value.trim() !== '') onTyping();
            }}
            placeholder={t('chat.composer.placeholder')}
            placeholderTextColor={c.muted}
            multiline
            maxLength={maxLength}
            accessibilityLabel={t('chat.composer.label')}
            style={[styles.input, { fontFamily: fontFamilyFor('regular', i18n.language), fontSize: scaled(tokens.fontSize.md, scale) }]}
            testID="composer-input"
          />
          {canSend || editing ? (
            <IconButton icon={Send} label={editing ? t('chat.composer.save') : t('chat.composer.send')} onPress={submit} disabled={!canSend || saving} primary testID="send" />
          ) : (
            <IconButton icon={Mic} label={t('chat.voice.record')} onPress={() => void recorder.start()} primary testID="voice-record" />
          )}
        </View>
      )}

      <Sheet visible={picking} onClose={() => setPicking(false)} title={t('chat.composer.attach')} testID="attach-sheet">
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            setPicking(false);
            const outcome = await pickImages(Math.max(1, maxFiles - files.length)).catch(() => null);
            if (outcome && 'files' in outcome) addFiles(outcome.files);
          }}
          style={styles.pickRow}
          testID="attach-photos"
        >
          <ImageIcon size={20} color={c.primary} />
          <Text>{t('chat.composer.photos')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            setPicking(false);
            const picked = await pickDocuments().catch(() => null);
            if (picked) addFiles(picked);
          }}
          style={styles.pickRow}
          testID="attach-documents"
        >
          <FileText size={20} color={c.primary} />
          <Text>{t('chat.composer.documents')}</Text>
        </Pressable>
        <UploadLimitHint maxMb={limitMb} testID="chat-upload-limit" />
      </Sheet>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { gap: tokens.space.xs, paddingHorizontal: tokens.space.sm, paddingVertical: tokens.space.sm, backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.xs },
  input: {
    flex: 1,
    minHeight: tokens.layout.controlHeight,
    maxHeight: tokens.layout.controlHeight * 3,
    paddingHorizontal: tokens.space.sm + 4,
    paddingTop: tokens.space.sm + 2,
    paddingBottom: tokens.space.sm + 2,
    borderRadius: tokens.radius.card,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceMuted,
    color: c.foreground,
  },
  iconButton: { width: tokens.layout.touchTarget, height: tokens.layout.touchTarget, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { backgroundColor: c.primary },
  primaryPressed: { backgroundColor: c.primaryHover },
  pressed: { backgroundColor: c.primarySoft },
  disabled: { opacity: 0.5 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingLeft: tokens.space.sm, borderLeftWidth: 3, borderLeftColor: c.primary, backgroundColor: c.surfaceMuted, borderRadius: tokens.radius.sm },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, paddingHorizontal: tokens.space.sm, paddingVertical: tokens.space.xs, borderRadius: tokens.radius.pill, backgroundColor: c.primarySoft, maxWidth: '100%' },
  fileName: { maxWidth: 180 },
  recording: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.layout.controlHeight, paddingHorizontal: tokens.space.sm },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 4, paddingHorizontal: tokens.space.sm },
}));
