/**
 * Legal AI assistant hooks (Phase 09, Phase 10). Same endpoints and query keys
 * as the web copy; contracts in docs/AI_INTEGRATION.md and docs/LEGAL_AI.md.
 * Every key is under ['ai'].
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { dashboardKeys } from '@/features/dashboard/queries';
import { queryString, type ListParams } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import { AiStreamInterrupted, AiStreamUnavailable, streamAiTurn } from './streaming';
import type {
  AiAction,
  AiActionParams,
  AiConversation,
  AiConversationDetail,
  AiConversationKind,
  AiLanguage,
  AiLibraryDetail,
  AiMessage,
  AiSource,
  AiStatus,
  AiStreamEvent,
  AiTurn,
} from './types';

export const aiKeys = {
  all: ['ai'] as const,
  status: ['ai', 'status'] as const,
  lists: ['ai', 'conversations'] as const,
  conversations: (params: ListParams) => ['ai', 'conversations', params] as const,
  conversation: (uuid: string) => ['ai', 'conversation', uuid] as const,
  librarySource: (uuid: string, section: string) => ['ai', 'library', 'source', uuid, section] as const,
};

/** Lists, usage figures and the dashboard widget change after every turn or edit. */
function refreshAiSummaries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: aiKeys.lists }),
    queryClient.invalidateQueries({ queryKey: aiKeys.status }),
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
  ]);
}

export function useAiStatus(enabled = true) {
  return useQuery({ queryKey: aiKeys.status, queryFn: () => apiRequest<AiStatus>('/ai/status'), enabled });
}

/** Confirms (accepted: true) or withdraws (false) the external-provider notice; answers with the new status. */
export function useAiConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (accepted: boolean) =>
      apiRequest<AiStatus>('/ai/consent', accepted ? { method: 'POST', body: { accepted: true } } : { method: 'DELETE' }),
    onSuccess: (status) => {
      queryClient.setQueryData(aiKeys.status, status);
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useAiConversations(params: ListParams) {
  return useQuery({
    queryKey: aiKeys.conversations(params),
    queryFn: () => apiRequest<Paginated<AiConversation>>(`/ai/conversations${queryString(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useAiConversation(uuid: string) {
  return useQuery({
    queryKey: aiKeys.conversation(uuid),
    queryFn: () => apiRequest<AiConversationDetail>(`/ai/conversations/${uuid}`),
    enabled: uuid !== '',
  });
}

export interface SendInput {
  /** The question; may be left out when `action` is given. */
  content?: string;
  /** Phase 10: a prepared task of the conversation kind. */
  action?: AiAction;
  /** Phase 10: only for `explain_law`. */
  params?: AiActionParams;
  /** Only when starting a conversation. */
  language?: AiLanguage;
  /** Only when starting a conversation (Phase 10); `general` when left out. */
  kind?: AiConversationKind;
  /** Case uuid of a `case` conversation. */
  case?: string;
  /** Document uuid of a `document` conversation. */
  document?: string;
}

/** Request body of POST /ai/conversations (new) or POST /ai/conversations/{uuid}/messages (existing). */
export function turnBody(input: SendInput, existing: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (input.content) body.content = input.content;
  if (input.action) body.action = input.action;
  if (input.params) body.params = input.params;
  if (existing) return body;
  if (input.language) body.language = input.language;
  if (input.kind && input.kind !== 'general') body.kind = input.kind;
  if (input.kind === 'case' && input.case) body.case = input.case;
  if (input.kind === 'document' && input.document) body.document = input.document;
  return body;
}

/** The answer while it is being written (streaming). */
export interface LiveTurn {
  /** Known once the server accepted the turn (`start`). */
  conversation: string | null;
  question: AiMessage | null;
  sources: AiSource[];
  text: string;
}

export function applyStreamEvent(live: LiveTurn, event: AiStreamEvent): LiveTurn {
  switch (event.event) {
    case 'start':
      return { ...live, conversation: event.data.conversation.uuid, question: event.data.user_message };
    case 'sources':
      return { ...live, sources: event.data.sources ?? [] };
    case 'delta':
      return { ...live, text: live.text + (event.data.text ?? '') };
    default:
      return live;
  }
}

/** A stored turn, or a streamed turn that ended early (stopped, connection lost, `error`). */
export type AiSendResult = { turn: AiTurn; interrupted: null } | { turn: null; interrupted: AiStreamInterrupted };

/**
 * Sends a question or a prepared task: starts a conversation (no
 * `conversation`) or continues one. With `stream` (status.streaming) the answer
 * is read as server-sent events and shown live (`live`); `stop()` ends reading
 * (the server still stores the answer, so the conversation is reloaded). When
 * streaming cannot start, the plain JSON request is used. A stored turn
 * ([user, assistant]) is appended to the cached conversation.
 */
export function useSendAiMessage(conversation?: string, options: { stream?: boolean } = {}) {
  const queryClient = useQueryClient();
  const [live, setLive] = useState<LiveTurn | null>(null);
  const controller = useRef<AbortController | null>(null);
  const stream = Boolean(options.stream);

  const mutation = useMutation({
    mutationFn: async (input: SendInput): Promise<AiSendResult> => {
      const path = conversation ? `/ai/conversations/${conversation}/messages` : '/ai/conversations';
      const body = turnBody(input, Boolean(conversation));
      if (stream) {
        const abort = new AbortController();
        controller.current = abort;
        setLive({ conversation: conversation ?? null, question: null, sources: [], text: '' });
        try {
          const turn = await streamAiTurn(path, body, {
            signal: abort.signal,
            onEvent: (event) => setLive((current) => (current ? applyStreamEvent(current, event) : current)),
          });
          return { turn, interrupted: null };
        } catch (error) {
          if (error instanceof AiStreamInterrupted) return { turn: null, interrupted: error };
          if (!(error instanceof AiStreamUnavailable)) throw error;
          // No stream support here: ask again without streaming (nothing was sent).
        } finally {
          controller.current = null;
        }
      }
      const turn = await apiRequest<AiTurn>(path, { method: 'POST', body });
      return { turn, interrupted: null };
    },
    onSuccess: (result) => {
      if (result.turn) {
        const turn = result.turn;
        queryClient.setQueryData<AiConversationDetail>(aiKeys.conversation(turn.conversation.uuid), (previous) => ({
          conversation: turn.conversation,
          messages: [...(previous?.messages ?? []), ...turn.messages],
        }));
      } else if (result.interrupted.conversation) {
        // The server keeps the question and stores the answer: show what it has.
        void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(result.interrupted.conversation) });
      }
      void refreshAiSummaries(queryClient);
    },
    onSettled: () => setLive(null),
  });

  const stop = useCallback(() => controller.current?.abort(), []);
  return { ...mutation, live, stop };
}

export function useUpdateAiConversation(uuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { title?: string; language?: AiLanguage }) =>
      apiRequest<AiConversation>(`/ai/conversations/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: (conversation) => {
      queryClient.setQueryData<AiConversationDetail>(aiKeys.conversation(uuid), (previous) =>
        previous ? { ...previous, conversation } : previous,
      );
      void refreshAiSummaries(queryClient);
    },
  });
}

export function useDeleteAiConversation(uuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<null>(`/ai/conversations/${uuid}`, { method: 'DELETE' }),
    // The screen leaves the conversation (replace); its unused cache entry is garbage-collected.
    onSuccess: () => {
      void refreshAiSummaries(queryClient);
    },
  });
}

// ── Legal reference library (Phase 10, read-only) ─────────────────────────

/** One act or judgment; with `section` only that section of an act. */
export function useAiLibrarySource(uuid: string, section = '') {
  return useQuery({
    queryKey: aiKeys.librarySource(uuid, section),
    queryFn: () => apiRequest<AiLibraryDetail>(`/ai/library/${uuid}${queryString({ section })}`),
    enabled: uuid !== '',
  });
}
