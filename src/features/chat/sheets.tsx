/** Bottom sheets of the chat (Phase 14): message actions, forward, report. */
import { CheckSquare, Copy, Flag, Forward, Pencil, Pin, PinOff, Reply, Square, Trash2, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { ChoiceChips } from '@/features/practice/components';
import { useDeviceLayout } from '@/navigation/deviceLayout';
import { tokens } from '@/theme/tokens';

import { ConversationAvatar } from './components';
import { useInbox, useReport } from './queries';
import { REPORT_REASONS, type ReportReason, type ReportSubject } from './types';
import { themedStyles } from '@/theme/themedStyles';
import { useReducedMotion } from '@/lib/reducedMotion';

const c = tokens.color;

export function Sheet({ visible, onClose, title, children, testID }: { visible: boolean; onClose: () => void; title: string; children: ReactNode; testID?: string }) {
  const reducedMotion = useReducedMotion();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { contentMaxWidth } = useDeviceLayout();
  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('chat.close')} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + tokens.space.md, maxWidth: contentMaxWidth }]} accessibilityViewIsModal testID={testID}>
          <View style={styles.sheetHead}>
            <Text variant="heading" accessibilityRole="header" style={styles.flex}>
              {title}
            </Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('chat.close')} hitSlop={8} style={styles.close}>
              <X size={22} color={c.foreground} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ActionRow({ icon: Icon, label, onPress, danger, testID }: { icon: LucideIcon; label: string; onPress: () => void; danger?: boolean; testID?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]} testID={testID}>
      <Icon size={20} color={danger ? c.dangerStrong : c.foreground} />
      <Text tone={danger ? 'danger' : 'default'}>{label}</Text>
    </Pressable>
  );
}

export interface MessageActionOptions {
  reactions: string[];
  myReaction: string | null;
  canReply: boolean;
  canCopy: boolean;
  canForward: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canPin: boolean;
  pinned: boolean;
  canReport: boolean;
}

export function MessageActionsSheet({
  visible,
  onClose,
  options,
  onAction,
}: {
  visible: boolean;
  onClose: () => void;
  options: MessageActionOptions;
  onAction: (action: 'reply' | 'copy' | 'forward' | 'edit' | 'delete' | 'pin' | 'report' | { react: string | null }) => void;
}) {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const run = (action: Parameters<typeof onAction>[0]) => {
    setConfirmDelete(false);
    onAction(action);
  };
  return (
    <Sheet visible={visible} onClose={() => { setConfirmDelete(false); onClose(); }} title={t('chat.message.actions')} testID="message-actions">
      {options.reactions.length > 0 ? (
        <View style={styles.emojiRow} accessibilityRole="radiogroup" accessibilityLabel={t('chat.reactions.choose')}>
          {options.reactions.map((emoji) => {
            const selected = options.myReaction === emoji;
            return (
              <Pressable
                key={emoji}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={t('chat.reactions.react', { emoji })}
                onPress={() => run({ react: selected ? null : emoji })}
                style={[styles.emoji, selected && styles.emojiSelected]}
                testID={`react-${emoji}`}
              >
                <Text variant="heading">{emoji}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {options.canReply ? <ActionRow icon={Reply} label={t('chat.actions.reply')} onPress={() => run('reply')} testID="action-reply" /> : null}
      {options.canCopy ? <ActionRow icon={Copy} label={t('chat.actions.copy')} onPress={() => run('copy')} testID="action-copy" /> : null}
      {options.canForward ? <ActionRow icon={Forward} label={t('chat.actions.forward')} onPress={() => run('forward')} testID="action-forward" /> : null}
      {options.canEdit ? <ActionRow icon={Pencil} label={t('chat.actions.edit')} onPress={() => run('edit')} testID="action-edit" /> : null}
      {options.canPin ? (
        <ActionRow icon={options.pinned ? PinOff : Pin} label={options.pinned ? t('chat.actions.unpin') : t('chat.actions.pin')} onPress={() => run('pin')} testID="action-pin" />
      ) : null}
      {options.canReport ? <ActionRow icon={Flag} label={t('chat.actions.report')} onPress={() => run('report')} testID="action-report" /> : null}
      {options.canDelete ? (
        confirmDelete ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <Text variant="small" tone="default">
              {t('chat.actions.deleteConfirm')}
            </Text>
            <View style={styles.buttons}>
              <Button title={t('practice.cancel')} variant="ghost" size="sm" onPress={() => setConfirmDelete(false)} />
              <Button title={t('chat.actions.delete')} variant="danger" size="sm" onPress={() => run('delete')} testID="confirm-delete-message" />
            </View>
          </View>
        ) : (
          <ActionRow icon={Trash2} label={t('chat.actions.delete')} onPress={() => setConfirmDelete(true)} danger testID="action-delete" />
        )
      ) : null}
    </Sheet>
  );
}

/** Pick up to `max` of the person's conversations (the server re-checks case threads). */
export function ForwardSheet({
  visible,
  onClose,
  exclude,
  max,
  pending,
  error,
  onForward,
}: {
  visible: boolean;
  onClose: () => void;
  exclude: string;
  max: number;
  pending: boolean;
  error: string | null;
  onForward: (conversations: string[]) => void;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>([]);
  const inbox = useInbox({ filter: 'all', q: '', page: 1 }, visible);
  const items = (inbox.data?.items ?? []).filter((item) => item.uuid !== exclude && !item.closed);
  const toggle = (uuid: string) =>
    setSelected((current) => (current.includes(uuid) ? current.filter((id) => id !== uuid) : current.length >= max ? current : [...current, uuid]));
  return (
    <Sheet visible={visible} onClose={() => { setSelected([]); onClose(); }} title={t('chat.forward.title')} testID="forward-sheet">
      <Text variant="small">{t('chat.forward.hint', { count: max })}</Text>
      {error ? <Notice tone="danger" message={error} testID="forward-error" /> : null}
      {items.length === 0 ? <Text variant="small">{inbox.isPending ? t('chat.loading') : t('chat.forward.none')}</Text> : null}
      {items.map((item) => {
        const checked = selected.includes(item.uuid);
        const Box = checked ? CheckSquare : Square;
        return (
          <Pressable
            key={item.uuid}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={item.title}
            onPress={() => toggle(item.uuid)}
            style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
            testID={`forward-to-${item.uuid}`}
          >
            <ConversationAvatar conversation={item} size={36} />
            <Text weight="medium" numberOfLines={1} style={styles.flex}>
              {item.title}
            </Text>
            <Box size={20} color={checked ? c.primary : c.muted} />
          </Pressable>
        );
      })}
      <Button
        title={t('chat.forward.send', { count: selected.length })}
        icon={Forward}
        disabled={selected.length === 0}
        loading={pending}
        onPress={() => onForward(selected)}
        testID="forward-send"
      />
    </Sheet>
  );
}

/** Report a message, a person, a group, a post or a comment to the moderators (a snapshot is kept). */
export function ReportSheet({ visible, onClose, subject }: { visible: boolean; onClose: () => void; subject: { type: ReportSubject; id: string } | null }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const report = useReport();
  const close = () => {
    report.reset();
    setDetails('');
    onClose();
  };
  return (
    <Sheet visible={visible && subject !== null} onClose={close} title={t('chat.report.title')} testID="report-sheet">
      {report.isSuccess ? (
        <>
          <Notice tone="success" message={t('chat.report.sent')} testID="report-sent" />
          <Button title={t('chat.close')} variant="secondary" onPress={close} />
        </>
      ) : (
        <>
          <Text variant="small">{t('chat.report.description')}</Text>
          <ChoiceChips<ReportReason>
            label={t('chat.report.reason')}
            value={reason}
            onChange={setReason}
            options={REPORT_REASONS.map((value) => ({ value, label: t(`chat.report.reasons.${value}`) }))}
            testID="report-reason"
          />
          <TextField label={t('chat.report.details')} value={details} onChangeText={setDetails} multiline maxLength={1000} style={styles.multiline} />
          {report.error ? <Notice tone="danger" message={report.error instanceof Error ? report.error.message : t('practice.loadError')} /> : null}
          <Button
            title={t('chat.report.submit')}
            icon={Flag}
            loading={report.isPending}
            onPress={() => subject && report.mutate({ type: subject.type, id: subject.id, reason, details: details.trim() || null })}
            testID="report-submit"
          />
        </>
      )}
    </Sheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
  sheet: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: c.surface,
    borderTopLeftRadius: tokens.radius.card,
    borderTopRightRadius: tokens.radius.card,
    boxShadow: tokens.shadow.raised,
    paddingTop: tokens.space.md,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: tokens.space.md, gap: tokens.space.sm },
  sheetBody: { padding: tokens.space.md, gap: tokens.space.sm },
  close: { minWidth: tokens.layout.touchTarget, minHeight: tokens.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  action: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 4, paddingHorizontal: tokens.space.sm, borderRadius: tokens.radius.control },
  pressed: { backgroundColor: c.primarySoft },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm, paddingBottom: tokens.space.sm },
  emoji: { width: tokens.layout.touchTarget + 4, height: tokens.layout.touchTarget + 4, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
  emojiSelected: { backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary },
  confirm: { gap: tokens.space.sm, padding: tokens.space.sm + 4, borderRadius: tokens.radius.control, backgroundColor: c.warningSoft },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  pick: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm + 4, minHeight: tokens.layout.touchTarget + 8, paddingHorizontal: tokens.space.xs, borderRadius: tokens.radius.control },
  multiline: { minHeight: tokens.layout.controlHeight * 2, textAlignVertical: 'top', paddingTop: tokens.space.sm },
}));
