/** Form values and crop maths for uploads and scans. Same logic as the web copy (frontend/src/features/documents/forms.ts). */
import type { AccessLevel, DocumentCategory, ScanPage } from './types';

/** Category, folder, visibility, tags and description entered with an upload, scan or edit. */
export interface MetaValues {
  category: DocumentCategory | '';
  folder: string;
  access_level: AccessLevel;
  tags: string[];
  description: string;
}

export const emptyMeta: MetaValues = { category: '', folder: '', access_level: 'case_team', tags: [], description: '' };

export type Crop = NonNullable<ScanPage['crop']>;
export type CropHandle = 'nw' | 'ne' | 'sw' | 'se' | 'move';

export const FULL_PAGE: Crop = { x: 0, y: 0, width: 1, height: 1 };
const MIN = 0.05;
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Moves one corner (or the whole box) by dx/dy, keeping the box inside the page and at least MIN in size. */
export function adjustCrop(crop: Crop, handle: CropHandle, dx: number, dy: number): Crop {
  let left = crop.x;
  let top = crop.y;
  let right = crop.x + crop.width;
  let bottom = crop.y + crop.height;
  if (handle === 'move') {
    return { x: clamp(left + dx, 0, 1 - crop.width), y: clamp(top + dy, 0, 1 - crop.height), width: crop.width, height: crop.height };
  }
  if (handle === 'nw' || handle === 'sw') left = clamp(left + dx, 0, right - MIN);
  if (handle === 'ne' || handle === 'se') right = clamp(right + dx, left + MIN, 1);
  if (handle === 'nw' || handle === 'ne') top = clamp(top + dy, 0, bottom - MIN);
  if (handle === 'sw' || handle === 'se') bottom = clamp(bottom + dy, top + MIN, 1);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The same crop after turning the page 90° clockwise (so it keeps covering the same part). */
export function rotateCropClockwise(crop: Crop | null): Crop | null {
  if (!crop) return null;
  return { x: 1 - (crop.y + crop.height), y: crop.x, width: crop.height, height: crop.width };
}

/** "High Court, bail , bail" → ["High Court", "bail"]: trimmed, de-duplicated (case-insensitive), at most 10 tags of 40 characters. */
export function parseTags(text: string): string[] {
  const tags: string[] = [];
  for (const raw of text.split(',')) {
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (tag !== '' && !tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag);
  }
  return tags.slice(0, 10);
}
