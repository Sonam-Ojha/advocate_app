import { History, RefreshCw, RotateCcw, Save, ScanText, Share2, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { formatDateTime } from '@/features/dashboard/format';
import { ConfirmAction, DetailRows, Pager, QueryState, Section, practiceStyles as s } from '@/features/practice/components';
import { UploadLimitHint, useUploadLimitMb } from '@/features/system/uploadLimits';
import { tokens } from '@/theme/tokens';

import { MetaFields, OpenFileButton, TextStatusBadge } from './components';
import { pickDocument } from './files';
import { describeDocumentActivity, extensionOf, fileProblem, formatBytes } from './format';
import type { MetaValues } from './forms';
import {
  useAddVersion,
  useDocumentActivity,
  useDocumentsConfig,
  useDocumentText,
  useRestoreVersion,
  useRetryText,
  useShareDocument,
  useUpdateDocument,
} from './queries';
import type { DocumentDetail, DocumentFolder } from './types';

const RETRYABLE = ['failed', 'unavailable', 'not_supported', 'no_text'];

/** Rename and edit category, folder, visibility, tags and description (read-only for archived documents or cases). */
export function DetailsPanel({ detail, folders, readOnly }: { detail: DocumentDetail; folders: DocumentFolder[]; readOnly: boolean }) {
  const { t, i18n } = useTranslation();
  const doc = detail.document;
  const save = useUpdateDocument(doc.uuid);
  const [title, setTitle] = useState(doc.title);
  const [meta, setMeta] = useState<MetaValues>({
    category: doc.category,
    folder: doc.folder?.uuid ?? '',
    access_level: doc.access_level,
    tags: doc.tags,
    description: doc.description ?? '',
  });
  const [saved, setSaved] = useState(false);
  const errors = fieldErrors(save.error);
  const message = formError(save.error, t('practice.saveError'), t('auth.networkError'));
  const lang = i18n.language;

  if (readOnly) {
    return (
      <Section title={t('documents.detail.details')}>
        <DetailRows
          items={[
            { label: t('documents.fields.category'), value: t(`documents.category.${doc.category}`) },
            { label: t('documents.fields.folder'), value: doc.folder?.name ?? t('documents.folders.unfiled') },
            { label: t('documents.fields.access'), value: t(`documents.access.${doc.access_level}`) },
            { label: t('documents.fields.tags'), value: doc.tags.join(', ') },
            { label: t('documents.fields.description'), value: doc.description },
            { label: t('documents.detail.uploadedBy'), value: doc.uploaded_by?.name },
            { label: t('documents.detail.added'), value: formatDateTime(doc.created_at, lang) },
          ]}
        />
      </Section>
    );
  }

  return (
    <Section title={t('documents.detail.details')} description={t('documents.detail.detailsHint')} testID="details-panel">
      <TextField label={t('documents.fields.title')} value={title} maxLength={200} onChangeText={setTitle} error={errors.title} testID="document-title" />
      <MetaFields values={meta} onChange={setMeta} folders={folders} errors={errors} canChangeAccess={doc.can_change_access} />
      {meta.access_level === 'restricted' && doc.access_level !== 'restricted' && doc.shared_with.length > 0 ? (
        <Notice tone="warning" message={t('documents.access.restrictRevokes')} />
      ) : null}
      {message ? <Notice tone="danger" message={message} /> : null}
      {saved && !save.isPending ? <Notice tone="success" message={t('documents.detail.saved')} /> : null}
      <Button
        title={t('practice.saveChanges')}
        icon={Save}
        loading={save.isPending}
        disabled={title.trim() === ''}
        testID="save-document"
        onPress={() => {
          setSaved(false);
          save.mutate(
            {
              title: title.trim(),
              category: meta.category || undefined,
              folder: meta.folder || null,
              tags: meta.tags,
              description: meta.description.trim() || null,
              ...(doc.can_change_access ? { access_level: meta.access_level } : {}),
            },
            { onSuccess: () => setSaved(true) },
          );
        }}
      />
      <Text variant="caption">{t('documents.detail.uploadedOn', { name: doc.uploaded_by?.name ?? '—', date: formatDateTime(doc.created_at, lang) })}</Text>
    </Section>
  );
}

/** Searchable text: status, an excerpt, the full text on request and a retry for failures. */
export function TextPanel({ detail, readOnly }: { detail: DocumentDetail; readOnly: boolean }) {
  const { t } = useTranslation();
  const doc = detail.document;
  const [showAll, setShowAll] = useState(false);
  const version = doc.file?.uuid ?? '';
  const full = useDocumentText(doc.uuid, version, showAll && version !== '');
  const retry = useRetryText(doc.uuid);
  const text = doc.text;
  if (!text) return null;
  const confidence = text.confidence !== null && text.confidence !== undefined ? Number(text.confidence) : null;
  const languages = (text.languages ?? '')
    .split('+')
    .filter(Boolean)
    .map((l) => t(`documents.text.lang_${l}`, { defaultValue: l }))
    .join(', ');

  return (
    <Section title={t('documents.text.title')} description={t('documents.text.description')} testID="document-text">
      <TextStatusBadge status={text.status} />
      <Text variant="small">{t(`documents.text.explain_${text.status}`)}</Text>
      {text.engine ? (
        <Text variant="caption">
          {t('documents.text.engine', { engine: t(`documents.text.engines.${text.engine}`, { defaultValue: text.engine }), languages: languages || '—' })}
          {confidence !== null ? ` · ${t('documents.text.confidence', { value: Math.round(confidence) })}` : ''}
        </Text>
      ) : null}
      {text.excerpt && !showAll ? (
        <Card padding="md" style={{ backgroundColor: tokens.color.background }}>
          <Text variant="small" tone="default">
            {text.excerpt}
          </Text>
        </Card>
      ) : null}
      {showAll ? (
        full.data ? (
          <Card padding="md" style={{ backgroundColor: tokens.color.background }} testID="full-text">
            <Text variant="small" tone="default" selectable>
              {full.data.text ?? ''}
            </Text>
          </Card>
        ) : (
          <QueryState isPending={full.isPending} isError={full.isError} error={full.error} retrying={full.isFetching} onRetry={() => void full.refetch()} />
        )
      ) : null}
      <View style={s.wrapRow}>
        {text.status === 'completed' ? (
          <Button title={showAll ? t('documents.text.hide') : t('documents.text.showAll')} variant="secondary" size="sm" icon={ScanText} onPress={() => setShowAll((v) => !v)} />
        ) : null}
        {!readOnly && RETRYABLE.includes(text.status) ? (
          <Button title={t('documents.text.retry')} variant="secondary" size="sm" icon={RefreshCw} loading={retry.isPending} onPress={() => retry.mutate()} />
        ) : null}
      </View>
    </Section>
  );
}

/** Choose which of the case's clients can see the document in their portal. */
export function SharingPanel({ detail, readOnly }: { detail: DocumentDetail; readOnly: boolean }) {
  const { t, i18n } = useTranslation();
  const doc = detail.document;
  const share = useShareDocument(doc.uuid);
  const initial = doc.shared_with.map((c) => c.uuid);
  const [selected, setSelected] = useState<string[]>(initial);
  const message = formError(share.error, t('practice.saveError'), t('auth.networkError'));
  const changed = selected.length !== initial.length || selected.some((uuid) => !initial.includes(uuid));
  const blocked = doc.access_level === 'restricted' ? t('documents.share.restricted') : doc.archived_at ? t('documents.share.archived') : null;

  return (
    <Section title={t('documents.share.title')} description={t('documents.share.description')} testID="share-panel">
      {blocked ? <Notice tone="warning" message={blocked} /> : null}
      {detail.case_clients.length === 0 ? (
        <Text variant="small">{t('documents.share.noClients')}</Text>
      ) : (
        detail.case_clients.map((client) => {
          const current = doc.shared_with.find((c) => c.uuid === client.uuid);
          return (
            <View key={client.uuid} style={s.between}>
              <View style={s.flex}>
                <Text weight="semibold">{client.name}</Text>
                <View style={s.wrapRow}>
                  {client.portal ? <Badge tone="success" label={t('documents.share.portal')} /> : <Badge label={t('documents.share.noPortal')} />}
                  {current ? <Text variant="caption">{t('documents.share.sharedOn', { date: formatDateTime(current.shared_at, i18n.language) })}</Text> : null}
                </View>
              </View>
              <Switch
                value={selected.includes(client.uuid)}
                disabled={readOnly || Boolean(blocked)}
                onValueChange={(on) => setSelected((list) => (on ? [...list, client.uuid] : list.filter((uuid) => uuid !== client.uuid)))}
                accessibilityLabel={client.name}
                trackColor={{ true: tokens.color.primary, false: tokens.color.border }}
                testID={`share-${client.uuid}`}
              />
            </View>
          );
        })
      )}
      {detail.case_clients.some((c) => !c.portal) ? <Text variant="caption">{t('documents.share.noPortalHint')}</Text> : null}
      {message ? <Notice tone="danger" message={message} /> : null}
      {!readOnly && !blocked && detail.case_clients.length > 0 ? (
        <Button title={t('documents.share.save')} icon={Share2} loading={share.isPending} disabled={!changed} onPress={() => share.mutate(selected)} testID="save-sharing" />
      ) : null}
    </Section>
  );
}

/** Version history: open any version, upload a new one, or make an earlier one current again. */
export function VersionsPanel({ detail, readOnly }: { detail: DocumentDetail; readOnly: boolean }) {
  const { t, i18n } = useTranslation();
  const doc = detail.document;
  const config = useDocumentsConfig();
  const add = useAddVersion(doc.uuid);
  const maxMb = useUploadLimitMb('documents', config.max_upload_mb) ?? config.max_upload_mb;
  const restore = useRestoreVersion(doc.uuid);
  const [problem, setProblem] = useState<string | null>(null);
  const lang = i18n.language;
  const addError = formError(add.error, t('documents.upload.failed'), t('auth.networkError')) ?? fieldErrors(add.error).file ?? null;
  const restoreError = formError(restore.error, t('practice.saveError'), t('auth.networkError'));

  const upload = async () => {
    const file = await pickDocument();
    if (!file) return;
    const issue = fileProblem(file, { allowed: config.allowed_extensions, maxMb }, t);
    setProblem(issue);
    if (!issue) add.mutate(file);
  };

  return (
    <Section title={t('documents.versions.title')} description={t('documents.versions.description')} testID="versions-panel">
      {!readOnly ? (
        <Button
          title={add.isPending ? t('documents.versions.uploading') : t('documents.versions.upload')}
          variant="secondary"
          icon={Upload}
          loading={add.isPending}
          onPress={() => void upload()}
          testID="upload-version"
        />
      ) : null}
      {!readOnly ? <UploadLimitHint maxMb={maxMb} testID="version-upload-limit" /> : null}
      {problem || addError ? <Notice tone="danger" message={problem ?? addError ?? ''} /> : null}
      {restoreError ? <Notice tone="danger" message={restoreError} /> : null}
      {detail.versions.map((version) => {
        const current = version.uuid === doc.file?.uuid;
        return (
          <View key={version.uuid} style={[s.gap, { borderTopWidth: 1, borderTopColor: tokens.color.border, paddingTop: tokens.space.sm }]} testID={`version-${version.version_number}`}>
            <View style={s.wrapRow}>
              <Text weight="semibold">{t('documents.versions.label', { number: version.version_number })}</Text>
              {current ? <Badge tone="success" label={t('documents.versions.current')} /> : null}
              <Badge label={t(`documents.versions.source_${version.source}`)} />
            </View>
            <Text variant="caption">
              {[version.original_name, formatBytes(version.size_bytes, lang), version.uploaded_by?.name, formatDateTime(version.created_at, lang)].filter(Boolean).join(' · ')}
            </Text>
            <View style={s.wrapRow}>
              <OpenFileButton
                path={`/documents/${doc.uuid}/download?version=${version.uuid}`}
                fileName={`${doc.title}.${version.extension || extensionOf(version.original_name)}`}
                label={t('documents.download')}
                variant="ghost"
                download
              />
              {!current && !readOnly ? (
                <ConfirmAction
                  label={t('documents.versions.restore')}
                  question={t('documents.versions.restoreConfirm', { number: version.version_number })}
                  confirmLabel={t('documents.versions.restore')}
                  icon={RotateCcw}
                  pending={restore.isPending}
                  onConfirm={() => restore.mutate(version.uuid)}
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </Section>
  );
}

/** Who did what with the document (advocates and clients), newest first. */
export function ActivityPanel({ uuid }: { uuid: string }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const query = useDocumentActivity(uuid, page);
  const data = query.data;

  return (
    <Section title={t('documents.activity.title')} description={t('documents.activity.description')} testID="activity-panel">
      {!data ? (
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} onRetry={() => void query.refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={History} title={t('documents.activity.empty')} />
      ) : (
        data.items.map((item) => (
          <View key={item.uuid} style={{ borderTopWidth: 1, borderTopColor: tokens.color.border, paddingTop: tokens.space.xs }}>
            <Text variant="small" tone="default">
              {describeDocumentActivity(item, t)}
            </Text>
            <Text variant="caption">
              {[
                item.actor ? `${item.actor.name}${item.actor.role === 'client' ? ` (${t('documents.activity.client')})` : ''}` : null,
                formatDateTime(item.occurred_at, i18n.language),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        ))
      )}
      {data ? <Pager pagination={data.pagination} onChange={setPage} /> : null}
    </Section>
  );
}
