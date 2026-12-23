import type { Href } from 'expo-router';

/**
 * Links to the Legal AI assistant (Phase 09, Phase 10). It has its own hidden tab
 * (/advocate/ai since 2026-12-22, a stack that belongs to no tab button). Since 2026-12-23 it opens
 * straight into a chat, like a messaging assistant; past chats are in the history. The
 * dashboard widget, the "Ask Legal AI" quick action, Settings and the case /
 * document screens open it. Built in one place: typed routes list dynamic
 * routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export const aiRoutes = {
  /** The assistant's chat (a new general conversation). */
  home: href('/advocate/ai'),
  /** Past conversations, usage and the external-provider confirmation. */
  history: href('/advocate/ai/history'),
  newConversation: href('/advocate/ai/new'),
  /** New conversation that starts in a setup mode, or with a suggested question in the composer. */
  newConversationWith: ({ mode, prompt }: { mode?: 'case' | 'document' | 'law'; prompt?: string }) => {
    const query = [mode ? `mode=${mode}` : null, prompt ? `prompt=${encodeURIComponent(prompt)}` : null].filter(Boolean).join('&');
    return href(`/advocate/ai/new${query ? `?${query}` : ''}`);
  },
  /** New conversation about a case (Phase 10). */
  newCaseConversation: (caseUuid: string) => href(`/advocate/ai/new?case=${encodeURIComponent(caseUuid)}`),
  /** New conversation about a document (Phase 10). */
  newDocumentConversation: (documentUuid: string) => href(`/advocate/ai/new?document=${encodeURIComponent(documentUuid)}`),
  /** `notice`: a streamed answer ended early (stopped / interrupted) while the conversation was being created. */
  conversation: (uuid: string, notice?: 'stopped' | 'interrupted') => href(`/advocate/ai/${uuid}${notice ? `?notice=${notice}` : ''}`),
  /** Legal reference library entry (a verified citation), optionally one section of an act. */
  library: (uuid: string, section?: string | null) =>
    href(`/advocate/ai/library/${uuid}${section ? `?section=${encodeURIComponent(section)}` : ''}`),
};
