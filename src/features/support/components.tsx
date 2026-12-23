/** Support ticket pieces (Phase 16): status badge, topic icons and picker, the file picker of the forms and a ticket file button. */
import {
  BadgeCheck,
  Check,
  CircleHelp,
  CreditCard,
  FileText,
  ImageIcon,
  Paperclip,
  Sparkles,
  UserRound,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, IconTile, Notice, useToast, type Tone } from '@/components/ui';
import { softTone } from '@/components/ui/tones';
import { openProtectedFile, pickDocuments, pickImages, splitByUploadLimit } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { tooLargeMessage, useUploadLimitMb } from '@/features/system/uploadLimits';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { attachmentPath } from './queries';
import type { TicketAttachment, TicketCategory, TicketStatus } from './types';

const STATUS_TONE: Record<TicketStatus, Tone> = {
  open: 'primary',
  assigned: 'primary',
  in_progress: 'accent',
  waiting_for_user: 'warning',
  resolved: 'success',
  closed: 'neutral',
};

/** Icon and colour of each ticket topic (list rows and the topic picker). */
export const TICKET_TOPIC: Record<TicketCategory, { icon: LucideIcon; tone: Tone }> = {
  account: { icon: UserRound, tone: 'primary' },
  billing: { icon: CreditCard, tone: 'success' },
  technical: { icon: Wrench, tone: 'warning' },
  verification: { icon: BadgeCheck, tone: 'accent' },
  ai: { icon: Sparkles, tone: 'accent' },
  other: { icon: CircleHelp, tone: 'neutral' },
};

/** The ticket topic as a two-column grid of icon tiles; a radio group for screen readers. */
export function TopicPicker({
  label,
  value,
  options,
  onChange,
  error,
  testID,
}: {
  label: string;
  value: TicketCategory | '';
  options: TicketCategory[];
  onChange: (value: TicketCategory) => void;
  error?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const c = tokens.color;
  return (
    <View style={styles.box}>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={label} testID={testID}>
        {options.map((option) => {
          const selected = option === value;
          const topic = TICKET_TOPIC[option] ?? TICKET_TOPIC.other;
          const name = t(`support.categories.${option}`);
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={name}
              accessibilityState={{ checked: selected, selected }}
              aria-checked={selected}
              onPress={() => onChange(option)}
              style={({ pressed }) => [
                styles.topic,
                selected && { borderColor: c.primary, backgroundColor: softTone.primary.background },
                !selected && error ? { borderColor: c.danger } : null,
                pressed && !selected && { backgroundColor: c.surfaceMuted },
              ]}
            >
              <IconTile icon={topic.icon} tone={topic.tone} size="sm" />
              <Text variant="label" weight={selected ? 'semibold' : 'medium'} style={styles.topicLabel} numberOfLines={2}>
                {name}
              </Text>
              {selected ? (
                <View style={styles.tick}>
                  <Check size={12} strokeWidth={3} color={c.primaryForeground} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status]} label={t(`support.status.${status}`)} testID="ticket-status" />;
}

/**
 * Photos or documents to send with a ticket or reply (images and PDFs; the server checks the type and size). At most `max`
 * files; picked files can be removed before sending.
 */
export function AttachmentPicker({
  files,
  onChange,
  max,
  maxMb,
  testID,
}: {
  files: PickedFile[];
  onChange: (files: PickedFile[]) => void;
  max: number;
  maxMb: number;
  testID?: string;
}) {
  const { t } = useTranslation();
  // Phase 19 (D6): the console's support limit from `config.app.uploads` (the ticket options' own value as a fallback).
  const limitMb = useUploadLimitMb('support', maxMb);
  const [refused, setRefused] = useState<string | null>(null);
  const full = files.length >= max;
  const add = (picked: PickedFile[] | null) => {
    if (!picked) return;
    const { accepted, tooLarge } = splitByUploadLimit(picked, limitMb);
    setRefused(tooLargeMessage(tooLarge, limitMb, t));
    if (accepted.length > 0) onChange([...files, ...accepted].slice(0, max));
  };
  return (
    <View style={styles.box} testID={testID}>
      <View style={styles.drop}>
        <View style={styles.dropIcon}>
          <Paperclip size={20} color={tokens.color.primary} />
        </View>
        <Text variant="caption" style={styles.center}>
          {t('support.files.hint', { count: max, mb: limitMb ?? maxMb })}
        </Text>
      <View style={styles.row}>
        <Button
          title={t('support.files.photos')}
          size="sm"
          variant="secondary"
          icon={ImageIcon}
          disabled={full}
          onPress={async () => {
            const outcome = await pickImages(Math.max(1, max - files.length)).catch(() => null);
            add(outcome && 'files' in outcome ? outcome.files : null);
          }}
          testID={testID ? `${testID}-photos` : undefined}
        />
        <Button
          title={t('support.files.documents')}
          size="sm"
          variant="secondary"
          icon={FileText}
          disabled={full}
          onPress={async () => add(await pickDocuments().catch(() => null))}
          testID={testID ? `${testID}-documents` : undefined}
        />
      </View>
      </View>
      {refused ? <Notice tone="danger" message={refused} testID={testID ? `${testID}-too-large` : undefined} /> : null}
      {files.map((file, index) => (
        <View key={`${file.uri}-${index}`} style={styles.file}>
          <IconTile icon={file.mimeType.startsWith('image/') ? ImageIcon : FileText} tone="primary" size="sm" />
          <Text variant="small" weight="medium" numberOfLines={1} style={styles.flex}>
            {file.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('support.files.remove', { name: file.name })}
            onPress={() => onChange(files.filter((_, i) => i !== index))}
            hitSlop={12}
          >
            <X size={tokens.iconSize.sm} color={tokens.color.muted} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** A file of the ticket: opened in the system viewer after the API's ownership check. */
export function AttachmentButton({ attachment }: { attachment: TicketAttachment }) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <Button
      title={attachment.name}
      size="sm"
      variant="ghost"
      icon={attachment.kind === 'image' ? ImageIcon : FileText}
      accessibilityLabel={t('support.files.open', { name: attachment.name })}
      onPress={() => void openProtectedFile(attachmentPath(attachment.uuid), attachment.name).catch(() => toast.show({ message: t('support.files.openFailed'), tone: 'danger' }))}
      testID={`attachment-${attachment.uuid}`}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    box: { gap: tokens.space.sm },
    row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: tokens.space.sm },
    center: { textAlign: 'center' },
    drop: {
      alignItems: 'center',
      gap: tokens.space.sm,
      padding: tokens.space.md,
      borderRadius: tokens.radius.card - 4,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: tokens.color.borderStrong,
      backgroundColor: tokens.color.surfaceMuted,
    },
    dropIcon: {
      width: 40,
      height: 40,
      borderRadius: tokens.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.color.primarySoft,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    topic: {
      flexGrow: 1,
      flexBasis: '46%',
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      paddingVertical: tokens.space.sm,
      paddingLeft: tokens.space.sm,
      paddingRight: tokens.space.sm + 4,
      borderRadius: tokens.radius.card - 4,
      borderWidth: 1,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surface,
    },
    topicLabel: { flex: 1, minWidth: 0 },
    tick: {
      position: 'absolute',
      top: -6,
      right: -6,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.color.primary,
    },
    flex: { flex: 1, minWidth: 0 },
    file: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      padding: tokens.space.sm,
      borderRadius: tokens.radius.control,
      borderWidth: 1,
      borderColor: tokens.color.border,
      backgroundColor: tokens.color.surface,
    },
  }),
);
