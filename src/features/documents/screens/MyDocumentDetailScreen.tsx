import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Briefcase } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { formatDateTime } from '@/features/dashboard/format';
import { QueryState, practiceStyles as s } from '@/features/practice/components';
import { practiceRoutes } from '@/features/practice/routes';
import { tokens } from '@/theme/tokens';

import { CategoryBadge } from '../components';
import { formatBytes } from '../format';
import { DocumentPreview } from '../Preview';
import { useMyDocument } from '../queries';

/** Client portal: one shared document — preview, open and download. */
export function MyDocumentDetailScreen() {
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();
  const { t, i18n } = useTranslation();
  const query = useMyDocument(uuid);
  const doc = query.data;

  if (!doc) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('documents.client.title') }} />
        <QueryState isPending={query.isPending} isError={query.isError} error={query.error} retrying={query.isFetching} skeleton="detail" onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const lang = i18n.language;
  const fileName = doc.file ? `${doc.title}.${doc.file.extension}` : doc.title;

  return (
    <Screen testID="my-document-detail" refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <Stack.Screen options={{ title: t('documents.client.title') }} />
      <View style={s.hero}>
        <Text variant="title" accessibilityRole="header">
          {doc.title}
        </Text>
        <View style={s.wrapRow}>
          <CategoryBadge category={doc.category} />
          {doc.file ? (
            <Text variant="small">
              {[doc.file.extension.toUpperCase(), formatBytes(doc.file.size_bytes, lang), doc.file.page_count ? t('documents.pages', { count: doc.file.page_count }) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
        </View>
        <Text variant="small">{t('documents.client.sharedBy', { name: doc.shared_by?.name ?? '—', date: formatDateTime(doc.shared_at, lang) })}</Text>
        <Link href={practiceRoutes.myCase(doc.case.uuid)} asChild>
          <Text tone="primary" weight="semibold" accessibilityRole="link">
            <Briefcase size={14} color={tokens.color.primary} /> {doc.case.title}
          </Text>
        </Link>
      </View>
      {doc.file ? (
        <DocumentPreview
          previewPath={`/my/documents/${doc.uuid}/preview`}
          downloadPath={`/my/documents/${doc.uuid}/download`}
          previewable={doc.file.previewable}
          mimeType={doc.file.mime_type}
          extension={doc.file.extension}
          title={doc.title}
          fileName={fileName}
        />
      ) : null}
    </Screen>
  );
}
