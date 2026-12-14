import { Archive, Download, ExternalLink, Lock, ScanText, Share2, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, IconTile, Notice, SegmentedControl, TextField, type Tone } from '@/components/ui';
import { formatDateTime } from '@/features/dashboard/format';
import { ChoiceChips, LinkRow, practiceStyles as s } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { openProtectedFile } from './files';
import { fileIcon, formatBytes } from './format';
import { parseTags, type MetaValues } from './forms';
import { documentRoutes } from './routes';
import {
  ACCESS_LEVELS,
  DOCUMENT_CATEGORIES,
  type AccessLevel,
  type ClientDocument,
  type DocumentCategory,
  type DocumentFolder,
  type DocumentItem,
  type TextStatus,
} from './types';
import { themedStyles } from '@/theme/themedStyles';

/** Icon-only button with a spoken label and a full-size touch target. */
export function IconAction({
  icon: Icon,
  label,
  onPress,
  disabled,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.icon, pressed && styles.iconPressed, disabled && styles.iconDisabled]}
      testID={testID}
    >
      <Icon size={18} color={disabled ? tokens.color.muted : tokens.color.foreground} />
    </Pressable>
  );
}

const TEXT_TONE: Record<TextStatus, Tone> = {
  pending: 'neutral',
  processing: 'primary',
  completed: 'success',
  no_text: 'neutral',
  failed: 'danger',
  unavailable: 'warning',
  not_supported: 'neutral',
};

export function CategoryBadge({ category }: { category: DocumentCategory | string }) {
  const { t } = useTranslation();
  return <Badge tone="primary" label={t(`documents.category.${category}`, { defaultValue: category })} />;
}

/** Searchable-text status of a version (OCR / text layer). */
export function TextStatusBadge({ status }: { status: TextStatus }) {
  const { t } = useTranslation();
  return <Badge tone={TEXT_TONE[status]} icon={ScanText} label={t(`documents.textStatus.${status}`)} testID="text-status" />;
}

export function AccessBadge({ level }: { level: AccessLevel }) {
  const { t } = useTranslation();
  if (level !== 'restricted') return null;
  return <Badge tone="warning" icon={Lock} label={t('documents.access.restricted')} />;
}

/** File-type tile (PDF, image, Word, spreadsheet, text). */
export function FileTile({ extension }: { extension: string | null | undefined }) {
  return <IconTile icon={fileIcon(extension)} tone={extension === 'pdf' ? 'danger' : 'primary'} size="sm" />;
}

/** One row of an advocate document list. */
export function DocumentRow({ item, first, showCase = true }: { item: DocumentItem; first?: boolean; showCase?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const meta = [
    showCase ? item.case.title : null,
    item.folder?.name,
    item.file ? `${item.file.extension.toUpperCase()} · ${formatBytes(item.file.size_bytes, lang)}` : null,
    item.file?.page_count ? t('documents.pages', { count: item.file.page_count }) : null,
    formatDateTime(item.updated_at, lang),
  ].filter(Boolean);

  return (
    <LinkRow href={documentRoutes.document(item.uuid)} first={first} label={item.title} testID={`document-row-${item.uuid}`}>
      <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
        <FileTile extension={item.file?.extension} />
        <View style={s.flex}>
          <Text weight="semibold" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="caption" numberOfLines={2}>
            {meta.join(' · ')}
          </Text>
        </View>
      </View>
      {item.match ? (
        <Text variant="small" tone="default" numberOfLines={2}>
          {item.match}
        </Text>
      ) : null}
      <View style={s.wrapRow}>
        <CategoryBadge category={item.category} />
        <AccessBadge level={item.access_level} />
        {item.shared_with.length > 0 ? <Badge tone="success" icon={Share2} label={t('documents.sharedCount', { count: item.shared_with.length })} /> : null}
        {item.archived_at ? <Badge icon={Archive} label={t('practice.archivedBadge')} /> : null}
        {item.tags.map((tag) => (
          <Text key={tag} variant="caption">
            #{tag}
          </Text>
        ))}
      </View>
    </LinkRow>
  );
}

/** One row of the client's shared documents. */
export function ClientDocumentRow({ item, first, showCase = true }: { item: ClientDocument; first?: boolean; showCase?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const meta = [
    showCase ? item.case.title : null,
    item.file ? `${item.file.extension.toUpperCase()} · ${formatBytes(item.file.size_bytes, lang)}` : null,
    item.shared_at ? t('documents.client.sharedOn', { date: formatDateTime(item.shared_at, lang) }) : null,
  ].filter(Boolean);
  return (
    <LinkRow href={documentRoutes.myDocument(item.uuid)} first={first} label={item.title} testID={`my-document-row-${item.uuid}`}>
      <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
        <FileTile extension={item.file?.extension} />
        <View style={s.flex}>
          <Text weight="semibold" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="caption" numberOfLines={2}>
            {meta.join(' · ')}
          </Text>
        </View>
      </View>
      <CategoryBadge category={item.category} />
    </LinkRow>
  );
}

/** Opens a protected file in the device's viewer (or a new tab on the web) and reports failures. */
export function OpenFileButton({
  path,
  fileName,
  label,
  variant = 'primary',
  download = false,
  testID,
}: {
  path: string;
  fileName: string;
  label?: string;
  /** Download (saves / shares the file) rather than open: shows the download icon. */
  download?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  testID?: string;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <View style={s.gap}>
      <Button
        title={label ?? t('documents.app.open')}
        variant={variant}
        size="sm"
        icon={download ? Download : ExternalLink}
        loading={pending}
        testID={testID}
        onPress={async () => {
          setPending(true);
          setFailed(false);
          try {
            await openProtectedFile(path, fileName);
          } catch {
            setFailed(true);
          } finally {
            setPending(false);
          }
        }}
      />
      {failed ? <Notice tone="danger" message={t('documents.app.openFailed')} /> : null}
    </View>
  );
}

/** Category, folder, visibility, tags and description: shared by upload, scan and edit forms. */
export function MetaFields({
  values,
  onChange,
  folders,
  errors = {},
  canChangeAccess = true,
}: {
  values: MetaValues;
  onChange: (values: MetaValues) => void;
  folders: DocumentFolder[];
  errors?: Record<string, string>;
  canChangeAccess?: boolean;
}) {
  const { t } = useTranslation();
  const [tagText, setTagText] = useState(values.tags.join(', '));
  const set = <K extends keyof MetaValues>(key: K, value: MetaValues[K]) => onChange({ ...values, [key]: value });

  return (
    <View style={s.gap}>
      <ChoiceChips<DocumentCategory | ''>
        label={t('documents.fields.category')}
        value={values.category}
        onChange={(category) => set('category', category)}
        error={errors.category}
        options={DOCUMENT_CATEGORIES.map((c) => ({ value: c, label: t(`documents.category.${c}`) }))}
        testID="category-choice"
      />
      <ChoiceChips<string>
        label={t('documents.fields.folder')}
        value={values.folder}
        onChange={(folder) => set('folder', folder)}
        error={errors.folder}
        options={[{ value: '', label: t('documents.folders.unfiled') }, ...folders.map((f) => ({ value: f.uuid, label: f.name }))]}
        testID="folder-choice"
      />
      {canChangeAccess ? (
        <View style={s.gap}>
          <SegmentedControl<AccessLevel>
            label={t('documents.fields.access')}
            value={values.access_level}
            onChange={(level) => set('access_level', level)}
            options={ACCESS_LEVELS.map((level) => ({ value: level, label: t(`documents.access.${level}`), icon: level === 'restricted' ? Lock : undefined }))}
            testID="access-choice"
          />
          <Text variant="small">{t(`documents.access.${values.access_level}Hint`)}</Text>
        </View>
      ) : (
        <Text variant="small">{t('documents.access.onlyUploader')}</Text>
      )}
      <TextField
        label={t('documents.app.tagsLabel')}
        hint={errors.tags ?? t('documents.app.tagsHint')}
        error={errors.tags}
        value={tagText}
        onChangeText={(text) => {
          setTagText(text);
          set('tags', parseTags(text));
        }}
        autoCapitalize="none"
        testID="tags-field"
      />
      <TextField
        label={t('documents.fields.description')}
        value={values.description}
        onChangeText={(text) => set('description', text)}
        error={errors.description}
        multiline
        maxLength={2000}
        style={s.multiline}
      />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  icon: {
    width: tokens.layout.touchTarget,
    height: tokens.layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: tokens.radius.control,
  },
  iconPressed: { backgroundColor: tokens.color.surfaceMuted },
  iconDisabled: { opacity: 0.5 },
}));
