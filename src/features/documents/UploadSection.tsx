import { FileUp, Trash2, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { practiceStyles as s } from '@/features/practice/components';
import { useUploadLimitMb } from '@/features/system/uploadLimits';
import { tokens } from '@/theme/tokens';

import { FileTile, IconAction, MetaFields } from './components';
import { pickDocuments } from './files';
import { extensionOf, fileProblem, formatBytes } from './format';
import { emptyMeta, type MetaValues } from './forms';
import { useDocumentsConfig, useUploadDocuments } from './queries';
import type { DocumentFolder, DocumentItem, PickedFile } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;

/**
 * Upload one or more files to a case: each file becomes its own document with
 * the same category, folder, visibility and tags. Files are checked against
 * the server's limits first; the server checks type, size and content again.
 */
export function UploadSection({
  caseUuid,
  folders,
  initialFolder = '',
  onDone,
}: {
  caseUuid: string;
  folders: DocumentFolder[];
  initialFolder?: string;
  onDone?: (items: DocumentItem[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const config = useDocumentsConfig();
  const upload = useUploadDocuments(caseUuid);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState<MetaValues>({ ...emptyMeta, folder: initialFolder });
  const [done, setDone] = useState<number | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Phase 19 (D6): the console's document limit from `config.app.uploads`.
  const maxMb = useUploadLimitMb('documents', config.max_upload_mb) ?? config.max_upload_mb;
  const limits = { allowed: config.allowed_extensions, maxMb };
  const problems = files.map((file) => fileProblem(file, limits, t));
  const tooMany = files.length > config.max_files_per_upload;
  const serverErrors = fieldErrors(upload.error);
  const message = formError(upload.error, t('documents.upload.failed'), t('auth.networkError'));

  const choose = async () => {
    setDone(null);
    const picked = await pickDocuments();
    if (!picked) return;
    setFiles((current) => {
      const seen = new Set(current.map((f) => `${f.name}:${f.size}`));
      return [...current, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))];
    });
  };

  const submit = () => {
    setLocalError(null);
    if (files.length === 0) return setLocalError(t('documents.upload.chooseFiles'));
    if (!meta.category) return setLocalError(t('documents.upload.chooseCategory'));
    if (tooMany || problems.some(Boolean)) return setLocalError(t('documents.upload.fixFiles'));
    upload.mutate(
      {
        files,
        title: files.length === 1 ? title.trim() || undefined : undefined,
        category: meta.category,
        folder: meta.folder || null,
        access_level: meta.access_level,
        tags: meta.tags,
        description: meta.description.trim() || null,
      },
      {
        onSuccess: (data) => {
          setDone(data.items.length);
          setFiles([]);
          setTitle('');
          onDone?.(data.items);
        },
      },
    );
  };

  return (
    <View style={s.gap} testID="upload-section">
      {done !== null ? <Notice tone="success" message={`${t('documents.upload.done', { count: done })}. ${t('documents.upload.doneHint')}`} /> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('documents.app.chooseFiles')}
        onPress={() => void choose()}
        style={({ pressed }) => [styles.drop, pressed && styles.dropPressed]}
        testID="choose-files"
      >
        <FileUp size={28} color={c.primary} />
        <Text weight="semibold">{t('documents.app.chooseFiles')}</Text>
        <Text variant="small" style={styles.center}>
          {`${t('documents.app.filesHint', { count: config.max_files_per_upload, mb: maxMb })} ${config.allowed_extensions.map((e) => e.toUpperCase()).join(', ')}`}
        </Text>
      </Pressable>

      {files.length > 0 ? (
        <View style={styles.list} accessibilityLabel={t('documents.upload.selected')} testID="selected-files">
          {files.map((file, index) => {
            const problem = problems[index] ?? serverErrors[`files.${index}`] ?? null;
            return (
              <View key={`${file.name}:${file.size}`} style={[styles.file, index > 0 && styles.divider]}>
                <FileTile extension={extensionOf(file.name)} />
                <View style={s.flex}>
                  <Text weight="medium" numberOfLines={1}>
                    {file.name}
                  </Text>
                  <Text variant="caption" tone={problem ? 'danger' : 'muted'}>
                    {problem ?? (file.size !== null ? formatBytes(file.size, i18n.language) : '')}
                  </Text>
                </View>
                <IconAction
                  icon={Trash2}
                  label={t('documents.upload.remove', { name: file.name })}
                  onPress={() => setFiles((current) => current.filter((_, i) => i !== index))}
                />
              </View>
            );
          })}
        </View>
      ) : null}
      {tooMany ? <Notice tone="warning" message={t('documents.upload.tooMany', { count: config.max_files_per_upload })} /> : null}

      {files.length === 1 ? (
        <TextField label={t('documents.fields.title')} hint={t('documents.upload.titleHint')} value={title} maxLength={200} onChangeText={setTitle} error={serverErrors.title} />
      ) : files.length > 1 ? (
        <Text variant="small">{t('documents.upload.titlesFromNames')}</Text>
      ) : null}

      <MetaFields values={meta} onChange={setMeta} folders={folders} errors={serverErrors} />

      {localError ? <Notice tone="warning" message={localError} /> : null}
      {message ? <Notice tone="danger" message={message} /> : null}

      <Button title={t('documents.upload.submit', { count: files.length })} icon={Upload} loading={upload.isPending} disabled={files.length === 0} onPress={submit} testID="submit-upload" />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  drop: {
    alignItems: 'center',
    gap: tokens.space.xs,
    paddingVertical: tokens.space.lg,
    paddingHorizontal: tokens.space.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: c.border,
    borderRadius: tokens.radius.card,
    backgroundColor: c.background,
  },
  dropPressed: { borderColor: c.primary, backgroundColor: c.primarySoft },
  center: { textAlign: 'center' },
  list: { borderWidth: 1, borderColor: c.border, borderRadius: tokens.radius.card },
  file: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingHorizontal: tokens.space.sm, paddingVertical: tokens.space.xs },
  divider: { borderTopWidth: 1, borderTopColor: c.border },
}));
