import { Image } from 'expo-image';
import { ArrowDown, ArrowUp, Camera, Crop as CropIcon, ImagePlus, RotateCcw, RotateCw, ScanLine, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import { Button, Notice, SegmentedControl, TextField } from '@/components/ui';
import { fieldErrors, formError } from '@/features/auth/formErrors';
import { practiceStyles as s } from '@/features/practice/components';
import { tokens } from '@/theme/tokens';

import { IconAction, MetaFields } from './components';
import { CropEditor } from './CropEditor';
import { pickImages, takePhoto, type PickOutcome } from './files';
import { fileProblem } from './format';
import { emptyMeta, rotateCropClockwise, type MetaValues } from './forms';
import { useDocumentsConfig, useScanDocument } from './queries';
import type { DocumentDetail, DocumentFolder, ScanPage } from './types';
import { themedStyles } from '@/theme/themedStyles';

const c = tokens.color;
const THUMB = 96;
const SCAN_TYPES = ['jpg', 'jpeg', 'png', 'webp'];

/**
 * Scan paper pages with the camera (or choose photos): turn, crop and order
 * them, then save one PDF (or a single image). The server applies the turns
 * and crops, builds the PDF and reads the text (English and Hindi OCR).
 */
export function ScanSection({
  caseUuid,
  folders,
  initialFolder = '',
  onDone,
}: {
  caseUuid: string;
  folders: DocumentFolder[];
  initialFolder?: string;
  onDone?: (detail: DocumentDetail) => void;
}) {
  const { t } = useTranslation();
  const config = useDocumentsConfig();
  const scan = useScanDocument(caseUuid);
  const counter = useRef(0);
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [cropping, setCropping] = useState<string | null>(null);
  const [format, setFormat] = useState<'pdf' | 'image'>('pdf');
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState<MetaValues>({ ...emptyMeta, folder: initialFolder });
  const [notice, setNotice] = useState<string | null>(null);

  const limits = { allowed: SCAN_TYPES, maxMb: config.scan_max_page_mb };
  const problems = pages.map((page) => fileProblem(page.file, limits, t));
  const serverErrors = fieldErrors(scan.error);
  const message = formError(scan.error, t('documents.scan.failed'), t('auth.networkError'));
  const effectiveFormat = pages.length > 1 ? 'pdf' : format;

  const add = (outcome: PickOutcome, deniedKey: string) => {
    setNotice(null);
    if (!outcome) return;
    if ('denied' in outcome) return setNotice(t(deniedKey));
    setPages((current) => [
      ...current,
      ...outcome.files.map((file) => {
        counter.current += 1;
        return { id: `page-${counter.current}`, file, rotation: 0 as const, crop: null };
      }),
    ]);
  };

  const update = (id: string, change: (page: ScanPage) => ScanPage) => setPages((current) => current.map((p) => (p.id === id ? change(p) : p)));
  const rotate = (id: string, clockwise: boolean) =>
    update(id, (page) => {
      // A left turn is three right turns; the crop turns with the page.
      let crop = page.crop;
      for (let i = 0; i < (clockwise ? 1 : 3); i++) crop = rotateCropClockwise(crop);
      return { ...page, rotation: ((page.rotation + (clockwise ? 90 : 270)) % 360) as ScanPage['rotation'], crop };
    });
  const move = (from: number, to: number) =>
    setPages((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      const [page] = next.splice(from, 1);
      next.splice(to, 0, page);
      return next;
    });

  const submit = () => {
    setNotice(null);
    if (pages.length === 0) return setNotice(t('documents.scan.addPages'));
    if (pages.length > config.scan_max_pages) return setNotice(t('documents.scan.tooMany', { count: config.scan_max_pages }));
    if (problems.some(Boolean)) return setNotice(t('documents.upload.fixFiles'));
    if (!title.trim()) return setNotice(t('documents.scan.titleRequired'));
    if (!meta.category) return setNotice(t('documents.upload.chooseCategory'));
    scan.mutate(
      {
        pages,
        format: effectiveFormat,
        title: title.trim(),
        category: meta.category,
        folder: meta.folder || null,
        access_level: meta.access_level,
        tags: meta.tags,
        description: meta.description.trim() || null,
      },
      { onSuccess: (detail) => onDone?.(detail) },
    );
  };

  return (
    <View style={s.gap} testID="scan-section">
      <View style={styles.intro}>
        <Text variant="small">{t('documents.scan.intro', { count: config.scan_max_pages })}</Text>
        <View style={s.wrapRow}>
          <Button title={t('documents.scan.takePhoto')} icon={Camera} onPress={async () => add(await takePhoto(), 'documents.app.cameraDenied')} testID="scan-camera" />
          <Button
            title={t('documents.scan.addImages')}
            variant="secondary"
            icon={ImagePlus}
            onPress={async () => add(await pickImages(Math.max(1, config.scan_max_pages - pages.length)), 'documents.app.photosDenied')}
            testID="scan-images"
          />
        </View>
      </View>

      {pages.length > 0 ? (
        <View style={s.gap} accessibilityLabel={t('documents.scan.pages')} testID="scan-pages">
          {pages.map((page, index) => {
            const label = t('documents.scan.page', { number: index + 1 });
            const problem = problems[index] ?? serverErrors[`pages.${index}`] ?? null;
            return (
              <View key={page.id} style={styles.page} testID={`scan-page-${index + 1}`}>
                <View style={[s.wrapRow, { flexWrap: 'nowrap' }]}>
                  <View style={styles.thumb}>
                    <Image
                      source={{ uri: page.file.uri }}
                      contentFit="contain"
                      accessibilityLabel={label}
                      style={[styles.thumbImage, { transform: [{ rotate: `${page.rotation}deg` }] }]}
                    />
                  </View>
                  <View style={s.flex}>
                    <Text weight="semibold">{label}</Text>
                    {page.crop ? <Text variant="caption">{t('documents.scan.cropEdit')}</Text> : null}
                    {problem ? (
                      <Text variant="caption" tone="danger">
                        {problem}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.tools}>
                  <IconAction icon={RotateCcw} label={t('documents.scan.rotateLeft', { page: label })} onPress={() => rotate(page.id, false)} />
                  <IconAction icon={RotateCw} label={t('documents.scan.rotateRight', { page: label })} onPress={() => rotate(page.id, true)} />
                  <IconAction icon={ArrowUp} label={t('documents.scan.moveUp', { page: label })} onPress={() => move(index, index - 1)} disabled={index === 0} />
                  <IconAction
                    icon={ArrowDown}
                    label={t('documents.scan.moveDown', { page: label })}
                    onPress={() => move(index, index + 1)}
                    disabled={index === pages.length - 1}
                  />
                  <IconAction
                    icon={CropIcon}
                    label={t('documents.scan.cropPage', { page: label })}
                    onPress={() => setCropping((current) => (current === page.id ? null : page.id))}
                  />
                  <IconAction
                    icon={Trash2}
                    label={t('documents.scan.remove', { page: label })}
                    onPress={() => setPages((current) => current.filter((p) => p.id !== page.id))}
                  />
                </View>
                {cropping === page.id ? (
                  <View style={s.gap}>
                    <CropEditor page={page} label={label} onChange={(crop) => update(page.id, (p) => ({ ...p, crop }))} />
                    <Button title={t('documents.scan.cropDone')} variant="secondary" size="sm" onPress={() => setCropping(null)} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      <SegmentedControl<'pdf' | 'image'>
        label={t('documents.scan.saveAs')}
        value={effectiveFormat}
        onChange={(value) => setFormat(pages.length > 1 ? 'pdf' : value)}
        options={[
          { value: 'pdf', label: t('documents.scan.formatPdf') },
          { value: 'image', label: t('documents.scan.formatImage') },
        ]}
        testID="scan-format"
      />
      {pages.length > 1 ? <Text variant="small">{t('documents.scan.multiPagePdf')}</Text> : null}

      <TextField label={t('documents.fields.title')} value={title} maxLength={200} onChangeText={setTitle} error={serverErrors.title} testID="scan-title" />
      <MetaFields values={meta} onChange={setMeta} folders={folders} errors={serverErrors} />

      {notice ? <Notice tone="warning" message={notice} /> : null}
      {message ? <Notice tone="danger" message={message} /> : null}

      <Button title={t('documents.scan.submit', { count: pages.length })} icon={ScanLine} loading={scan.isPending} disabled={pages.length === 0} onPress={submit} testID="submit-scan" />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  intro: {
    gap: tokens.space.sm,
    padding: tokens.space.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: c.border,
    borderRadius: tokens.radius.card,
    backgroundColor: c.background,
  },
  page: { gap: tokens.space.sm, padding: tokens.space.sm, borderWidth: 1, borderColor: c.border, borderRadius: tokens.radius.card, backgroundColor: c.surface },
  thumb: { width: THUMB, height: THUMB, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: tokens.radius.control, backgroundColor: c.surfaceMuted },
  thumbImage: { width: THUMB, height: THUMB },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xxs },
}));
