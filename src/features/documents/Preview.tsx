import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Card, Notice } from '@/components/ui';
import { practiceStyles as s } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { FileTile, OpenFileButton } from './components';
import { useProtectedImage } from './queries';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Preview card: images are shown inline (loaded with the user's token and
 * kept in memory only); PDFs and other files open in the device's viewer.
 */
export function DocumentPreview({
  previewPath,
  downloadPath,
  previewable,
  mimeType,
  extension,
  title,
  fileName,
}: {
  previewPath: string;
  downloadPath: string;
  previewable: boolean;
  mimeType: string;
  extension: string;
  title: string;
  fileName: string;
}) {
  const { t } = useTranslation();
  const isImage = previewable && mimeType.startsWith('image/');
  const image = useProtectedImage(isImage ? previewPath : null);
  const [failed, setFailed] = useState(false);

  return (
    <Card padding="lg" testID="document-preview">
      {isImage ? (
        image.source && !failed ? (
          <Image
            source={image.source}
            accessibilityLabel={title}
            contentFit="contain"
            // Never write protected files to the shared image disk cache.
            cachePolicy="memory"
            onError={() => setFailed(true)}
            style={styles.image}
            testID="preview-image"
          />
        ) : image.isError || failed ? (
          <Notice tone="danger" message={t('documents.preview.failed')} />
        ) : (
          <View style={styles.loading}>
            <ActivityIndicator color={tokens.color.primary} />
            <Text variant="small">{t('documents.preview.loading')}</Text>
          </View>
        )
      ) : (
        <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
          <FileTile extension={extension} />
          <Text variant="small" style={s.flex}>
            {previewable ? t('documents.app.openHint') : t('documents.preview.notAvailable')}
          </Text>
        </View>
      )}
      <View style={s.wrapRow}>
        <OpenFileButton path={previewable ? previewPath : downloadPath} fileName={fileName} testID="open-file" />
        <OpenFileButton path={downloadPath} fileName={fileName} label={t('documents.download')} variant="secondary" download testID="download-file" />
      </View>
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  image: { width: '100%', height: 420, borderRadius: tokens.radius.control, backgroundColor: tokens.color.surfaceMuted },
  loading: { alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.xl },
}));
