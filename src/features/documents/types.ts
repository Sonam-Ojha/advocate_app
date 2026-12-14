/**
 * Document management API contract (Phase 06).
 * Keep in sync with backend App\Http\Resources\Documents\* and the web copy
 * (frontend/src/features/documents/types.ts).
 */
import type { Paginated } from '@/features/practice/types';

export const DOCUMENT_CATEGORIES = [
  'pleading',
  'petition',
  'affidavit',
  'vakalatnama',
  'evidence',
  'order',
  'judgment',
  'notice',
  'agreement',
  'correspondence',
  'identity',
  'receipt',
  'other',
] as const;
export const ACCESS_LEVELS = ['case_team', 'restricted'] as const;
export const FILE_TYPES = ['pdf', 'image', 'word', 'spreadsheet', 'text'] as const;
export const TEXT_STATUSES = ['pending', 'processing', 'completed', 'no_text', 'failed', 'unavailable', 'not_supported'] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export type FileType = (typeof FILE_TYPES)[number];
export type TextStatus = (typeof TEXT_STATUSES)[number];
export type VersionSource = 'upload' | 'scan' | 'restore';
export type DocumentActivityType =
  | 'uploaded'
  | 'scanned'
  | 'version_added'
  | 'version_restored'
  | 'renamed'
  | 'updated'
  | 'moved'
  | 'access_changed'
  | 'shared'
  | 'unshared'
  | 'viewed'
  | 'downloaded'
  | 'archived'
  | 'restored'
  | 'ocr_requested';

export interface DocumentVersion {
  uuid: string;
  version_number: number;
  source: VersionSource;
  original_name: string;
  extension: string;
  mime_type: string;
  size_bytes: number;
  page_count: number | null;
  width: number | null;
  height: number | null;
  previewable: boolean;
  ocr_status: TextStatus;
  uploaded_by: { name: string } | null;
  created_at: string | null;
}

export interface DocumentText {
  status: TextStatus;
  engine: string | null;
  languages: string | null;
  confidence: string | number | null;
  excerpt: string | null;
}

export interface DocumentItem {
  uuid: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  access_level: AccessLevel;
  archived_at: string | null;
  case: { uuid: string; title: string; case_number: string | null; archived: boolean };
  folder: { uuid: string; name: string } | null;
  tags: string[];
  file: DocumentVersion | null;
  versions_count: number;
  text: DocumentText | null;
  shared_with: { uuid: string; name: string; shared_at: string | null }[];
  uploaded_by: { name: string } | null;
  can_change_access: boolean;
  created_at: string | null;
  updated_at: string | null;
  /** Passage of the extracted text around the search term (list searches only). */
  match?: string | null;
}

export interface DocumentDetail {
  document: DocumentItem;
  versions: DocumentVersion[];
  case_clients: { uuid: string; name: string; portal: boolean }[];
}

export interface DocumentFolder {
  uuid: string;
  name: string;
  documents_count: number;
  created_at: string | null;
}

export interface DocumentActivity {
  uuid: string;
  type: DocumentActivityType;
  properties: Record<string, unknown>;
  actor: { name: string; role: 'advocate' | 'client' | null } | null;
  occurred_at: string | null;
}

export interface DocumentTextResult {
  version: string;
  status: TextStatus;
  engine: string | null;
  languages: string | null;
  confidence: string | number | null;
  error: string | null;
  text: string | null;
  completed_at: string | null;
}

/** A document shared with the signed-in client (client portal). */
export interface ClientDocument {
  uuid: string;
  title: string;
  category: DocumentCategory;
  case: { uuid: string; title: string; case_number: string | null };
  file: {
    extension: string;
    mime_type: string;
    size_bytes: number;
    page_count: number | null;
    previewable: boolean;
    updated_at: string | null;
  } | null;
  shared_at: string | null;
  shared_by: { name: string } | null;
}

export interface DocumentInput {
  title?: string;
  description?: string | null;
  category?: DocumentCategory;
  folder?: string | null;
  access_level?: AccessLevel;
  tags?: string[];
}

/** Public config (GET /config → documents). */
export interface DocumentsConfig {
  max_upload_mb: number;
  max_files_per_upload: number;
  scan_max_pages: number;
  scan_max_page_mb: number;
  allowed_extensions: string[];
  ocr_enabled: boolean;
  ocr_languages: string[];
}

/**
 * A file picked on the device (document picker, camera or photo library).
 * Native pickers give a `uri`; on the web the picker also gives a `File`.
 */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  width?: number;
  height?: number;
  file?: File;
}

/** One page in the scanner: the original image plus how to rotate and crop it. */
export interface ScanPage {
  id: string;
  file: PickedFile;
  /** Clockwise. */
  rotation: 0 | 90 | 180 | 270;
  /** Normalized 0..1, relative to the page after rotation; null = whole page. */
  crop: { x: number; y: number; width: number; height: number } | null;
}

export type DocumentPage = Paginated<DocumentItem>;
