import type { TFunction } from 'i18next';

import { ApiError } from './client';

/**
 * Text for a failed request (Phase 16 screens): a stable error code the screen knows is translated as
 * `<namespace>.errors.<code>` (so the wording is the app's own, in the app language); a validation failure shows its first
 * field message (already in the request language); other failures show the server's message, or a generic one.
 */
export function apiErrorText(error: unknown, t: TFunction, namespace: string, known: readonly string[]): string | null {
  if (!error) return null;
  if (!(error instanceof ApiError)) return t('auth.genericError');
  if (known.includes(error.code)) return t(`${namespace}.errors.${error.code}`);
  if (error.code === 'network_error') return t('auth.networkError');
  if (error.code === 'validation_failed' && error.errors) {
    const first = Object.values(error.errors)[0]?.[0];
    if (first) return first;
  }
  return error.message || t('auth.genericError');
}
