/** Display helpers for documents. Same rules as the web copy (frontend/src/features/documents/format.ts). */
import type { TFunction } from 'i18next';
import { File as FileIcon, FileImage, FileSpreadsheet, FileText, FileType2, type LucideIcon } from 'lucide-react-native';

import { intlLocale } from '@/features/dashboard/format';

import type { DocumentActivity, FileType, PickedFile } from './types';

/** "2.4 MB" in the UI language. */
export function formatBytes(bytes: number, language: string | undefined): string {
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

/** File family from the extension (matches the API's `type` filter). */
export function fileType(extension: string | null | undefined): FileType | 'other' {
  switch ((extension ?? '').toLowerCase()) {
    case 'pdf':
      return 'pdf';
    case 'jpg':
    case 'jpeg':
    case 'png':
    case 'webp':
      return 'image';
    case 'doc':
    case 'docx':
      return 'word';
    case 'xls':
    case 'xlsx':
      return 'spreadsheet';
    case 'txt':
      return 'text';
    default:
      return 'other';
  }
}

const icons: Record<FileType | 'other', LucideIcon> = {
  pdf: FileText,
  image: FileImage,
  word: FileType2,
  spreadsheet: FileSpreadsheet,
  text: FileText,
  other: FileIcon,
};

export function fileIcon(extension: string | null | undefined): LucideIcon {
  return icons[fileType(extension)];
}

/** Lower-case extension of a file name ('' when none). */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** Checks a picked file against the server's limits before uploading (the server checks again). */
export function fileProblem(file: PickedFile, limits: { allowed: string[]; maxMb: number }, t: TFunction): string | null {
  const extension = extensionOf(file.name);
  if (!limits.allowed.includes(extension)) return t('documents.upload.typeNotAllowed', { types: limits.allowed.join(', ') });
  if (file.size === 0) return t('documents.upload.emptyFile');
  if (file.size !== null && file.size > limits.maxMb * 1024 * 1024) return t('documents.upload.tooLarge', { mb: limits.maxMb });
  return null;
}

const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const list = (value: unknown): string => (Array.isArray(value) ? value.map(str).join(', ') : str(value));

/** One-line description of an activity-log entry in the UI language (the API sends type + properties). */
export function describeDocumentActivity(activity: DocumentActivity, t: TFunction): string {
  const p = activity.properties ?? {};
  switch (activity.type) {
    case 'uploaded':
      return t('documents.activity.uploaded', { file: str(p.file) });
    case 'scanned':
      return t('documents.activity.scanned', { count: Number(p.pages ?? 1), format: str(p.format).toUpperCase() });
    case 'version_added':
      return t('documents.activity.version_added', { version: str(p.version), file: str(p.file) });
    case 'version_restored':
      return t('documents.activity.version_restored', { from: str(p.from), version: str(p.version) });
    case 'renamed':
      return t('documents.activity.renamed', { from: str(p.from), to: str(p.to) });
    case 'moved':
      return t('documents.activity.moved', { from: str(p.from) || t('documents.folders.unfiled'), to: str(p.to) || t('documents.folders.unfiled') });
    case 'access_changed':
      return t('documents.activity.access_changed', { to: t(`documents.access.${str(p.to) === 'restricted' ? 'restricted' : 'case_team'}`) });
    case 'updated':
      return t('documents.activity.updated', {
        fields: (Array.isArray(p.fields) ? p.fields : []).map((f) => t(`documents.fields.${str(f)}`)).join(', '),
      });
    case 'shared':
      return t('documents.activity.shared', { clients: list(p.clients) });
    case 'unshared':
      return t('documents.activity.unshared', { clients: list(p.clients) });
    case 'viewed':
    case 'downloaded':
    case 'archived':
    case 'restored':
    case 'ocr_requested':
      return t(`documents.activity.${activity.type}`);
    default:
      return activity.type;
  }
}
