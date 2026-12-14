/**
 * Picking files on the device and opening protected files from the API.
 *
 * Files are never opened from a public link: native builds download them with
 * the bearer token into the app's private cache (only the latest file is
 * kept) and hand them to the system viewer; the web fetches them into memory
 * and shows an object URL.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { apiBlob, apiUrl, authHeaders } from '@/lib/api/client';

import { extensionOf } from './format';
import type { PickedFile } from './types';

/** Result of a picker: the chosen files, permission refused, or cancelled (null). */
export type PickOutcome = { files: PickedFile[] } | { denied: true } | null;

const IMAGE_EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Several files from the system document picker (any type; the server validates). */
export async function pickDocuments(): Promise<PickedFile[] | null> {
  const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
  if (result.canceled) return null;
  return result.assets.map((asset) => ({
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType ?? 'application/octet-stream',
    size: asset.size ?? null,
    file: asset.file,
  }));
}

/** One file for a new version of a document. */
export async function pickDocument(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: '*/*' });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/octet-stream', size: asset.size ?? null, file: asset.file };
}

/** A camera or photo-library image as a scan page; the name always carries the real image type. */
function fromImage(asset: ImagePicker.ImagePickerAsset, index: number): PickedFile {
  const mimeType = asset.mimeType ?? 'image/jpeg';
  const extension = IMAGE_EXTENSIONS[mimeType] ?? 'jpg';
  const base = asset.fileName && extensionOf(asset.fileName) ? asset.fileName.slice(0, asset.fileName.lastIndexOf('.')) : `page-${Date.now()}-${index + 1}`;
  return {
    uri: asset.uri,
    name: `${base}.${extension}`,
    mimeType: IMAGE_EXTENSIONS[mimeType] ? mimeType : 'image/jpeg',
    size: asset.fileSize ?? null,
    width: asset.width,
    height: asset.height,
    file: asset.file,
  };
}

/** Photo of a paper page with the camera (asks for permission first). */
export async function takePhoto(): Promise<PickOutcome> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { denied: true };
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, exif: false });
  if (result.canceled) return null;
  return { files: result.assets.map(fromImage) };
}

/** Images from the photo library (the system photo picker needs no permission on current iOS and Android). */
export async function pickImages(limit: number): Promise<PickOutcome> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    orderedSelection: true,
    quality: 0.8,
    exif: false,
  });
  if (result.canceled) return null;
  return { files: result.assets.map(fromImage) };
}

/** True when a picked file is larger than `maxMb` (unknown sizes pass; the server still decides). */
export function exceedsUploadLimit(file: PickedFile, maxMb: number | null): boolean {
  return maxMb !== null && maxMb > 0 && file.size !== null && file.size > maxMb * 1024 * 1024;
}

/**
 * Splits picked files by the upload limit (Phase 19, D6: `config.app.uploads`), so a screen can refuse a file that is too large
 * before sending it, with a clear message.
 */
export function splitByUploadLimit(files: PickedFile[], maxMb: number | null): { accepted: PickedFile[]; tooLarge: PickedFile[] } {
  const accepted: PickedFile[] = [];
  const tooLarge: PickedFile[] = [];
  for (const file of files) (exceedsUploadLimit(file, maxMb) ? tooLarge : accepted).push(file);
  return { accepted, tooLarge };
}

/** Adds a picked file to a multipart form (a `File` on the web, `{uri, name, type}` on native). */
export function appendFile(form: FormData, key: string, file: PickedFile): void {
  if (file.file) {
    form.append(key, file.file, file.name);
    return;
  }
  // React Native's FormData accepts a file descriptor object.
  form.append(key, { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
}

/** Replaces characters that file systems reject; keeps Hindi and other letters. */
function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim();
  return cleaned === '' ? 'document' : cleaned.slice(0, 120);
}

/**
 * Opens a protected file: on the web in a new tab (from memory), on phones
 * and tablets in the system viewer (Quick Look, or an app that opens the type),
 * falling back to the share sheet so the user can save or open it elsewhere.
 */
export async function openProtectedFile(path: string, fileName: string): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(await apiBlob(path));
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }

  // Keep only the file being opened in the private cache.
  const folder = new Directory(Paths.cache, 'documents');
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true, idempotent: true });
  const file = await File.downloadFileAsync(apiUrl(path), new File(folder, safeFileName(fileName)), {
    headers: { Accept: '*/*', ...authHeaders() },
    idempotent: true,
  });
  if (await file.canPreview().catch(() => false)) {
    await file.preview();
    return;
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { dialogTitle: fileName });
    return;
  }
  throw new Error('no_viewer');
}
