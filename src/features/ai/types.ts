/**
 * Legal AI assistant contract (Phase 09, docs/AI_INTEGRATION.md; Phase 10,
 * docs/LEGAL_AI.md). Same shapes as the web copy (frontend/src/features/ai/types.ts);
 * keep in sync. The Super Admin console is web-only: the app has no admin types.
 */

/** `auto` answers in the language of each question; `en` and `hi` fix the language. */
export const AI_LANGUAGES = ['auto', 'en', 'hi'] as const;
export type AiLanguage = (typeof AI_LANGUAGES)[number];

/** Why the assistant cannot answer right now (`null` when it can). */
export type AiUnavailableReason = 'disabled' | 'not_configured' | 'consent_required';

export interface AiProviderInfo {
  provider: string;
  label: string;
  /** Messages leave the platform (Claude, OpenAI, Ollama on another host). */
  external: boolean;
}

/** One usage window; a `null` limit means "no limit", `0` means no requests. */
export interface AiUsageWindow {
  requests: number;
  request_limit: number | null;
  tokens: number;
  token_limit: number | null;
  /** Phase 16: what is left of the limits (null = no limit). Absent on older servers. */
  remaining_requests?: number | null;
  remaining_tokens?: number | null;
  /** Phase 16: extra requests / tokens the platform team granted for this window (already part of the limits). */
  extra_requests?: number;
  extra_tokens?: number;
  resets_at: string | null;
}

/** GET /ai/status (also returned by POST / DELETE /ai/consent). */
export interface AiStatus {
  available: boolean;
  reason: AiUnavailableReason | null;
  uses_external_provider: boolean;
  external_consent_at: string | null;
  providers: AiProviderInfo[];
  languages: AiLanguage[];
  max_message_length: number;
  /** Always false in Phase 09: no case, client or document data is sent. */
  case_data_shared: boolean;
  usage: { daily: AiUsageWindow; monthly: AiUsageWindow };
  /** Phase 10: a local provider (Ollama on this machine / private network) is usable. */
  local_available: boolean;
  /** Phase 10: case and document questions can be asked (feature on and `local_available`). */
  case_ai_available: boolean;
  /** Phase 10: how document passages are found (embedding model reachable or not). */
  document_search: AiDocumentSearch;
  /** Phase 10: entries in the legal reference library. */
  library: { acts: number; judgments: number };
  /** Phase 10: prepared tasks per conversation kind. */
  actions: Record<AiConversationKind, AiAction[]>;
  /** Phase 10: the POST endpoints answer as server-sent events on request. */
  streaming: boolean;
}

// ── Phase 10: conversation kinds, prepared tasks, grounding ───────────────

export const AI_CONVERSATION_KINDS = ['general', 'case', 'document'] as const;
export type AiConversationKind = (typeof AI_CONVERSATION_KINDS)[number];

export const AI_ACTIONS = ['explain_law', 'case_summary', 'court_questions', 'case_preparation', 'document_summary', 'document_analysis'] as const;
export type AiAction = (typeof AI_ACTIONS)[number];

/** Prepared tasks per kind when the status does not list them (same as the server). */
export const DEFAULT_AI_ACTIONS: Record<AiConversationKind, AiAction[]> = {
  general: ['explain_law'],
  case: ['case_summary', 'court_questions', 'case_preparation'],
  document: ['document_summary', 'document_analysis'],
};

export type AiDocumentSearch = 'semantic' | 'keyword' | 'unavailable';

/** `params` of `explain_law` (act ≤ 120, section ≤ 20 characters). */
export interface AiActionParams {
  act: string;
  section: string;
}

/** What a case / document conversation is about. */
export interface AiConversationContext {
  case: { uuid: string; title: string; case_number: string | null } | null;
  document: { uuid: string; title: string; case_uuid: string | null } | null;
}

/** What the model was given for an answer. `type: case` is the case record itself. */
export interface AiSource {
  type: 'case' | 'document' | 'library';
  uuid: string;
  title: string;
  /** e.g. "Passage 3", "Section 103". */
  label: string;
  /** At most 300 characters. */
  excerpt: string;
  url?: string | null;
}

/** Where a verified citation was found. */
export interface AiCitationSource {
  type: 'library' | 'document';
  uuid: string;
  title: string;
  section?: string | null;
  heading?: string | null;
  citation?: string | null;
  url?: string | null;
  /** Set when the cited section is no longer in force (`omitted`, `repealed`). */
  section_status?: string | null;
}

/** `link_only`: the library holds the official link and facts of an act, not its text. */
export type AiLibraryTextStatus = 'imported' | 'link_only';
export type AiLawStatus = 'in_force' | 'repealed';

/**
 * What the library knows about the act a citation names, whether or not the citation was
 * verified: its official page, whether its text is in the library, and if it was repealed.
 */
export interface AiLawNote {
  uuid: string;
  title: string;
  url?: string | null;
  text_status: AiLibraryTextStatus;
  status?: AiLawStatus | null;
  commenced_on?: string | null;
  repealed_on?: string | null;
  repealed_by?: string | null;
}

/** A legal reference found in an answer and checked against the library and the case's documents. */
export interface AiCitation {
  text: string;
  kind: 'statute' | 'judgment';
  status: 'verified' | 'not_verified';
  act?: string | null;
  section?: string | null;
  /** Only when verified. */
  source?: AiCitationSource | null;
  law?: AiLawNote | null;
}

export interface AiVerification {
  verified: number;
  not_verified: number;
}

export interface AiConversation {
  uuid: string;
  title: string;
  language: AiLanguage;
  /** Phase 10. */
  kind: AiConversationKind;
  /** Phase 10: the case / document of a case or document conversation. */
  context: AiConversationContext;
  message_count: number;
  last_message_at: string | null;
  created_at: string | null;
}

/** Stable provider error codes of a failed assistant message (translated as `ai.errors.<code>`). */
export const AI_ERROR_CODES = [
  'not_configured',
  'authentication_failed',
  'model_not_found',
  'rate_limited',
  'timeout',
  'connection_failed',
  'provider_unavailable',
  'bad_request',
  'refused',
  'empty_response',
  'provider_error',
] as const;
export type AiErrorCode = (typeof AI_ERROR_CODES)[number];

export interface AiMessage {
  uuid: string;
  role: 'user' | 'assistant';
  /** `null` for a failed assistant message. */
  content: string | null;
  status: 'completed' | 'failed';
  error_code: string | null;
  provider: string | null;
  provider_label: string | null;
  model: string | null;
  used_fallback: boolean;
  input_tokens: number | null;
  output_tokens: number | null;
  /** Phase 10: the prepared task of a user message (its `content` may be null). */
  action: AiAction | null;
  params: AiActionParams | null;
  /** Phase 10 (answers): what the model was given. */
  sources: AiSource[];
  /** Phase 10 (answers): references found in the answer, each checked. */
  citations: AiCitation[];
  verification: AiVerification;
  /** Phase 10: only part of a long document was read. */
  partial: boolean;
  created_at: string | null;
}

/** GET /ai/conversations/{uuid}: messages oldest first. */
export interface AiConversationDetail {
  conversation: AiConversation;
  messages: AiMessage[];
}

/** One chat turn (POST /ai/conversations and POST /ai/conversations/{uuid}/messages): [user, assistant]. */
export type AiTurn = AiConversationDetail;

/** `meta.limit` of 429 `ai_limit_reached`. */
export type AiLimitKind = 'daily_requests' | 'daily_tokens' | 'monthly_requests' | 'monthly_tokens';

// ── Phase 10: legal reference library (read-only) ─────────────────────────

export interface AiLibrarySection {
  number: string;
  heading: string | null;
  text: string;
  /** `in_force` | `omitted` | `repealed`. */
  status?: string;
  effective_from?: string | null;
  note?: string | null;
}

export interface AiLibraryAmendment {
  title: string;
  act_number: string | null;
  year: number | null;
  enacted_on: string | null;
  effective_on: string | null;
  sections: string[];
  note: string | null;
  source_url: string | null;
}

/** GET /ai/library (list entry). */
export interface AiLibraryItem {
  uuid: string;
  kind: 'act' | 'judgment';
  title: string;
  short_name: string | null;
  citations: string[];
  court: string | null;
  decided_on: string | null;
  year: number | null;
  source_url: string | null;
  sections_count: number;
  // Knowledge base extension (optional so an earlier payload still renders).
  text_status?: AiLibraryTextStatus;
  status?: AiLawStatus | null;
  act_number?: string | null;
  enacted_on?: string | null;
  commenced_on?: string | null;
  repealed_on?: string | null;
  repealed_by?: string | null;
  status_note?: string | null;
  case_number?: string | null;
  bench?: string | null;
  license?: string | null;
  attribution?: string | null;
}

/** GET /ai/library/{uuid}?section= : all sections, or only `section`. */
export interface AiLibraryDetail extends AiLibraryItem {
  aliases: string[];
  summary: string | null;
  sections: AiLibrarySection[];
  /** The beginning of a judgment's text (`body_truncated`); the rest is at the source. */
  body?: string | null;
  body_truncated?: boolean;
  amendments?: AiLibraryAmendment[];
}

// ── Phase 10: streamed turns (Accept: text/event-stream) ──────────────────

export type AiStreamEvent =
  | { event: 'start'; data: { conversation: AiConversation; user_message: AiMessage } }
  | { event: 'sources'; data: { sources: AiSource[] } }
  | { event: 'delta'; data: { text: string } }
  | { event: 'done'; data: { conversation: AiConversation; message: AiMessage } }
  | { event: 'error'; data: { error_code: string | null } };
