/**
 * File upload trigger (Phase 15): a dashed drop-zone style button that opens the system document
 * picker through `features/documents/files.ts` and hands the chosen files to the caller (the
 * server still validates type and size). Shows how many files are chosen.
 */
import { Paperclip, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { pickDocument, pickDocuments } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

import { Text } from '../Text';

export interface FileUploadButtonProps {
  label?: string;
  hint?: string;
  multiple?: boolean;
  disabled?: boolean;
  /** Files already chosen (shown as a count). */
  files?: PickedFile[];
  onPick: (files: PickedFile[]) => void;
  testID?: string;
}

export function FileUploadButton({ label, hint, multiple = false, disabled = false, files = [], onPick, testID = 'file-upload' }: FileUploadButtonProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const title = label ?? t(multiple ? 'ux.upload.chooseMany' : 'ux.upload.chooseOne');

  const pick = async () => {
    setBusy(true);
    try {
      if (multiple) {
        const picked = await pickDocuments();
        if (picked && picked.length > 0) onPick(picked);
      } else {
        const picked = await pickDocument();
        if (picked) onPick([picked]);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={files.length > 0 ? `${title}, ${t('ux.upload.chosen', { count: files.length })}` : title}
      accessibilityHint={hint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={() => void pick()}
      style={({ pressed }) => [styles.zone, pressed && styles.pressed, (disabled || busy) && styles.disabled]}
      testID={testID}
    >
      <View style={styles.icon}>
        <Upload size={tokens.iconSize.lg} color={tokens.color.primary} />
      </View>
      <Text weight="semibold" tone="primary">
        {title}
      </Text>
      {hint ? (
        <Text variant="small" style={styles.center}>
          {hint}
        </Text>
      ) : null}
      {files.length > 0 ? (
        <View style={styles.chosen}>
          <Paperclip size={tokens.iconSize.sm} color={tokens.color.muted} />
          <Text variant="small" numberOfLines={1}>
            {files.length === 1 ? files[0].name : t('ux.upload.chosen', { count: files.length })}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    zone: {
      alignItems: 'center',
      gap: tokens.space.xs + 2,
      padding: tokens.space.lg,
      borderRadius: tokens.radius.card,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: tokens.color.primary,
      backgroundColor: tokens.color.primarySoft,
    },
    pressed: { opacity: 0.85 },
    disabled: { opacity: 0.55 },
    icon: { width: tokens.iconSize.xl + tokens.space.md, height: tokens.iconSize.xl + tokens.space.md, borderRadius: tokens.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: tokens.color.surface },
    center: { textAlign: 'center' },
    chosen: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, maxWidth: '100%' },
  }),
);
