import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, Briefcase } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useCurrentPractice } from '@/features/chambers/queries';

import { Screen } from '@/components/Screen';
import { AskAiAboutDocument } from '@/features/ai/EntryPoints';
import { Text } from '@/components/Text';
import { Notice, SegmentedControl } from '@/components/ui';
import { ArchivedBadge, ConfirmAction, QueryState, practiceStyles as s } from '@/features/practice/components';
import { practiceRoutes } from '@/features/practice/routes';
import { tokens } from '@/theme/tokens';

import { AccessBadge, CategoryBadge, TextStatusBadge } from '../components';
import { formatBytes } from '../format';
import { ActivityPanel, DetailsPanel, SharingPanel, TextPanel, VersionsPanel } from '../Panels';
import { DocumentPreview } from '../Preview';
import { useDocument, useDocumentArchive, useFolders } from '../queries';

type Tab = 'details' | 'versions' | 'sharing' | 'activity';

/** Advocate: one document — preview, details and text, versions, sharing with clients and activity. */
export function DocumentDetailScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const { can } = useCurrentPractice();
  const query = useDocument(uuid);
  const archive = useDocumentArchive(uuid);
  const folders = useFolders(query.data?.document.case.uuid ?? '').data ?? [];
  const [tab, setTab] = useState<Tab>('details');
  const data = query.data;

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('documents.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const doc = data.document;
  const file = doc.file;
  // Editing, versions and archiving need documents.upload; sharing needs documents.share (Phase 08).
  const canUpload = can('documents.upload');
  const readOnly = Boolean(doc.archived_at) || doc.case.archived || !canUpload;
  const fileName = file ? `${doc.title}.${file.extension}` : doc.title;

  return (
    <Screen testID="document-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('documents.title') }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {doc.title}
        </Text>
        <View style={s.wrapRow}>
          <CategoryBadge category={doc.category} />
          <AccessBadge level={doc.access_level} />
          {doc.text ? <TextStatusBadge status={doc.text.status} /> : null}
          {doc.archived_at ? <ArchivedBadge /> : null}
        </View>
        {file ? (
          <Text variant="small">
            {[
              file.extension.toUpperCase(),
              formatBytes(file.size_bytes, i18n.language),
              file.page_count ? t('documents.pages', { count: file.page_count }) : null,
              t('documents.versions.label', { number: file.version_number }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
        <Link href={practiceRoutes.case(doc.case.uuid)} asChild>
          <Text tone="primary" weight="semibold" accessibilityRole="link" testID="document-case">
            <Briefcase size={14} color={tokens.color.primary} /> {doc.case.title}
          </Text>
        </Link>
      </View>

      {doc.archived_at ? <Notice tone="warning" message={t('documents.detail.archivedNotice')} /> : null}
      {doc.case.archived ? <Notice tone="warning" message={t('documents.detail.caseArchivedNotice')} /> : null}

      {doc.archived_at ? null : <AskAiAboutDocument documentUuid={doc.uuid} />}

      {file ? (
        <DocumentPreview
          previewPath={`/documents/${doc.uuid}/preview?version=${file.uuid}`}
          downloadPath={`/documents/${doc.uuid}/download`}
          previewable={file.previewable}
          mimeType={file.mime_type}
          extension={file.extension}
          title={doc.title}
          fileName={fileName}
        />
      ) : null}

      {!doc.case.archived && canUpload ? (
        <View style={s.wrapRow}>
          {doc.archived_at ? (
            <ConfirmAction
              label={t('practice.restore')}
              question={t('documents.detail.restoreConfirm')}
              confirmLabel={t('practice.restore')}
              icon={ArchiveRestore}
              pending={archive.isPending}
              onConfirm={() => archive.mutate(false)}
            />
          ) : (
            <ConfirmAction
              label={t('practice.archive')}
              question={t('documents.detail.archiveConfirm')}
              confirmLabel={t('practice.archive')}
              icon={Archive}
              variant="danger"
              pending={archive.isPending}
              onConfirm={() => archive.mutate(true)}
            />
          )}
        </View>
      ) : null}

      <SegmentedControl<Tab>
        label={t('documents.detail.sections')}
        value={tab}
        onChange={setTab}
        // Counts make the labels too long for equal shares on phones: keep full labels and scroll.
        scrollable
        testID="document-tabs"
        options={[
          { value: 'details', label: t('documents.detail.tabDetails') },
          { value: 'versions', label: `${t('documents.detail.tabVersions')} (${data.versions.length})` },
          { value: 'sharing', label: `${t('documents.detail.tabSharing')} (${doc.shared_with.length})` },
          { value: 'activity', label: t('documents.detail.tabActivity') },
        ]}
      />

      {tab === 'details' ? (
        <>
          <DetailsPanel key={doc.updated_at} detail={data} folders={folders} readOnly={readOnly} />
          <TextPanel detail={data} readOnly={readOnly} />
        </>
      ) : null}
      {tab === 'versions' ? <VersionsPanel detail={data} readOnly={readOnly} /> : null}
      {tab === 'sharing' ? <SharingPanel key={doc.shared_with.map((c) => c.uuid).join()} detail={data} readOnly={doc.case.archived || !can('documents.share')} /> : null}
      {tab === 'activity' ? <ActivityPanel uuid={doc.uuid} /> : null}
    </Screen>
  );
}
