/** Support ticket pieces (Phase 16): status badge, the file picker of the forms and a ticket file button. */
import { FileText, ImageIcon, Paperclip, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Notice, useToast, type Tone } from '@/components/ui';
import { openProtectedFile, pickDocuments, pickImages, splitByUploadLimit } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { tooLargeMessage, useUploadLimitMb } from '@/features/system/uploadLimits';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { attachmentPath } from './queries';
import type { TicketAttachment, TicketStatus } from './types';

const STATUS_TONE: Record<TicketStatus, Tone> = {
  open: 'primary',
  assigned: 'primary',
  in_progress: 'accent',
  waiting_for_user: 'warning',
  resolved: 'success',
  closed: 'neutral',
};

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
      <Text variant="caption">{t('support.files.hint', { count: max, mb: limitMb ?? maxMb })}</Text>
      {refused ? <Notice tone="danger" message={refused} testID={testID ? `${testID}-too-large` : undefined} /> : null}
      {files.map((file, index) => (
        <View key={`${file.uri}-${index}`} style={styles.file}>
          <Paperclip size={tokens.iconSize.sm} color={tokens.color.muted} />
          <Text variant="small" numberOfLines={1} style={styles.flex}>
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
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
    flex: { flex: 1, minWidth: 0 },
    file: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: tokens.space.sm,
      padding: tokens.space.sm,
      borderRadius: tokens.radius.control,
      backgroundColor: tokens.color.surfaceMuted,
    },
  }),
);
