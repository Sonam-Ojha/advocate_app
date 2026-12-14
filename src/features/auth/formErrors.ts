import { ApiError } from '@/lib/api/client';

/** First server validation message per field (`{ email: '…' }`). Same helper as the web app. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.errors) return {};
  return Object.fromEntries(Object.entries(error.errors).map(([field, messages]) => [field, messages[0] ?? '']));
}

/**
 * Message for the form-level notice. Validation errors are shown next to the
 * fields, so only other failures (403, 429, network…) produce one here.
 * Server messages are already localized (the client sends Accept-Language).
 */
export function formError(error: unknown, fallback: string, networkMessage: string): string | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.code === 'validation_failed' && error.errors) return null;
    if (error.code === 'network_error') return networkMessage;
    return error.message || fallback;
  }
  return fallback;
}
