import type { Href } from 'expo-router';

/**
 * Links to the Legal AI assistant (Phase 09, Phase 10). It lives in the
 * advocate's Settings tab (a stack), so the bottom bar keeps its six tabs; the
 * dashboard widget, the "Ask Legal AI" quick action, Settings and the case /
 * document screens open it. Built in one place: typed routes list dynamic
 * routes only in their `[uuid]` form, hence the cast.
 */
const href = (path: string) => path as Href;

export const aiRoutes = {
  home: href('/advocate/settings/ai'),
  newConversation: href('/advocate/settings/ai/new'),
  /** New conversation about a case (Phase 10). */
  newCaseConversation: (caseUuid: string) => href(`/advocate/settings/ai/new?case=${encodeURIComponent(caseUuid)}`),
  /** New conversation about a document (Phase 10). */
  newDocumentConversation: (documentUuid: string) => href(`/advocate/settings/ai/new?document=${encodeURIComponent(documentUuid)}`),
  /** `notice`: a streamed answer ended early (stopped / interrupted) while the conversation was being created. */
  conversation: (uuid: string, notice?: 'stopped' | 'interrupted') => href(`/advocate/settings/ai/${uuid}${notice ? `?notice=${notice}` : ''}`),
  /** Legal reference library entry (a verified citation), optionally one section of an act. */
  library: (uuid: string, section?: string | null) =>
    href(`/advocate/settings/ai/library/${uuid}${section ? `?section=${encodeURIComponent(section)}` : ''}`),
};
