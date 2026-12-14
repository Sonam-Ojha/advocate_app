/**
 * Upload limits (Phase 19, D6): the largest single file per kind comes from `GET /config` `data.app.uploads` (MB, set in the console).
 * Screens show it beside their file pickers and refuse a larger file before sending it; the server still decides. Files are picked
 * only through `features/documents/files.ts`.
 */
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Text';
import type { PickedFile } from '@/features/documents/types';
import type { UploadKind } from '@/lib/api/types';

import { usePublicConfig } from './queries';

/** The limit in MB from the config, else `fallback` (the feature's own limit), else null (unknown: nothing is refused here). */
export function useUploadLimitMb(kind: UploadKind, fallback?: number | null): number | null {
  const configured = usePublicConfig().data?.app?.uploads?.[kind];
  if (typeof configured === 'number' && configured > 0) return configured;
  return typeof fallback === 'number' && fallback > 0 ? fallback : null;
}

/** Translated refusal for files over the limit (one file is named), or null when none are. */
export function tooLargeMessage(tooLarge: PickedFile[], maxMb: number | null, t: TFunction): string | null {
  if (tooLarge.length === 0 || maxMb === null) return null;
  return tooLarge.length === 1
    ? t('uploads.tooLarge', { name: tooLarge[0].name, mb: maxMb })
    : t('uploads.tooLargeMany', { count: tooLarge.length, mb: maxMb });
}

/** "Up to N MB per file" beside a picker; nothing while the limit is unknown. */
export function UploadLimitHint({ maxMb, testID }: { maxMb: number | null; testID?: string }) {
  const { t } = useTranslation();
  if (maxMb === null) return null;
  return (
    <Text variant="caption" testID={testID}>
      {t('uploads.limit', { mb: maxMb })}
    </Text>
  );
}
