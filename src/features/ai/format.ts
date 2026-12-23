/** Legal AI helpers (Phase 09, Phase 10): languages, translated error codes, usage figures and task labels. Same as the web copy. */
import type { TFunction } from 'i18next';

import { formatDateTime } from '@/features/dashboard/format';
import { ApiError } from '@/lib/api/client';

import { AI_ERROR_CODES, type AiAction, type AiActionParams, type AiErrorCode, type AiLanguage, type AiLimitKind, type AiUsageWindow } from './types';

/** New conversations answer in the language of each question (Hindi question → Hindi answer). Same as the web copy. */
export const DEFAULT_AI_LANGUAGE: AiLanguage = 'auto';

/** The app language as an answer language (Hindi → `hi`, everything else → `en`). */
export function uiAiLanguage(language: string | undefined): AiLanguage {
  return (language ?? 'en').split('-')[0] === 'hi' ? 'hi' : 'en';
}

/** Translated reason of a failed assistant message; unknown codes read as a general provider error. */
export function messageErrorText(code: string | null, t: TFunction): string {
  const known: AiErrorCode = AI_ERROR_CODES.includes(code as AiErrorCode) ? (code as AiErrorCode) : 'provider_error';
  return t(`ai.errors.${known}`);
}

const LIMIT_KINDS: AiLimitKind[] = ['daily_requests', 'daily_tokens', 'monthly_requests', 'monthly_tokens'];

/**
 * Message for a request the API refused before asking a provider (limits,
 * consent, unavailable, throttle) or that failed on the way. Validation
 * messages come from the server (already in the request language).
 */
export function aiRequestError(error: unknown, t: TFunction, language: string | undefined): string | null {
  if (!error) return null;
  if (!(error instanceof ApiError)) return t('ai.errors.request_failed');
  switch (error.code) {
    case 'ai_limit_reached': {
      const kind = LIMIT_KINDS.find((k) => k === error.meta?.limit);
      const resetsAt = typeof error.meta?.resets_at === 'string' ? error.meta.resets_at : null;
      const limit = kind ? t(`ai.limits.${kind}`) : t('ai.limits.generic');
      return resetsAt
        ? t('ai.errors.ai_limit_reached', { limit, time: formatDateTime(resetsAt, language) })
        : t('ai.errors.ai_limit_reached_no_time', { limit });
    }
    case 'ai_consent_required':
    case 'ai_local_unavailable':
    case 'ai_document_no_text':
    case 'ai_action_invalid':
    case 'ai_unavailable':
    case 'ai_disabled':
    case 'too_many_requests':
    case 'ai_busy':
    case 'network_error':
      return t(`ai.errors.${error.code}`);
    case 'validation_failed': {
      const first = error.errors ? Object.values(error.errors)[0]?.[0] : undefined;
      return first ?? error.message;
    }
    default:
      return error.message || t('ai.errors.request_failed');
  }
}

/** "3 of 50 requests" / "3 requests (no limit)". */
export function usageLabel(window: AiUsageWindow, t: TFunction): string {
  return window.request_limit === null
    ? t('ai.usage.requestsNoLimit', { count: window.requests })
    : t('ai.usage.requestsOf', { count: window.requests, limit: window.request_limit });
}

/** Share of the request limit used, 0–100; null without a limit. */
export function usagePercent(window: AiUsageWindow): number | null {
  if (window.request_limit === null) return null;
  if (window.request_limit <= 0) return 100;
  return Math.min(100, Math.round((window.requests / window.request_limit) * 100));
}

/**
 * Label of a prepared task (Phase 10): what a user message with an action and
 * no text shows, and the task buttons. `explain_law` names the act and section.
 */
export function actionLabel(action: AiAction, params: AiActionParams | null | undefined, t: TFunction): string {
  if (action === 'explain_law' && params?.act && params.section) {
    return t('ai.actions.explain_law_named', { act: params.act, section: params.section });
  }
  return t(`ai.actions.${action}`);
}
