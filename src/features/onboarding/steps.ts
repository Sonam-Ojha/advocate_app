/**
 * Onboarding (Phase 15, D6). The checklist steps come from the server (`onboarding.steps`): steps
 * backed by data (first client, first case, …) are done when that data exists; the others when
 * they were seen. Each step opens a real screen; nothing is created for the person.
 */
import type { Href } from 'expo-router';

import { aiRoutes } from '@/features/ai/routes';
import { chatRoutes } from '@/features/chat/routes';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes } from '@/features/hearings/routes';
import { practiceRoutes } from '@/features/practice/routes';
import { shellRoutes, type AppRole } from '@/features/shell/routes';

export function stepHref(key: string, role: AppRole): Href | null {
  const shell = shellRoutes(role);
  if (role === 'client') {
    switch (key) {
      case 'profile':
        return shell.more;
      case 'case_access':
      case 'hearing_info':
        return practiceRoutes.myCases;
      case 'advocate_chat':
        return chatRoutes('client').home();
      case 'documents_notifications':
        return documentRoutes.myDocuments;
      default:
        return null;
    }
  }
  switch (key) {
    case 'profile':
    case 'notification_settings':
      return shell.more;
    case 'first_client':
      return practiceRoutes.newClient;
    case 'first_case':
      return practiceRoutes.newCase;
    case 'first_hearing':
      return hearingRoutes.newHearing();
    case 'first_document':
      return documentRoutes.newDocument();
    case 'ai_intro':
      return aiRoutes.home;
    case 'chat_intro':
      return chatRoutes('advocate').home();
    default:
      return null;
  }
}

// ── Replaying the intro from settings ─────────────────────────────────────

let replayRequested = false;
const listeners = new Set<() => void>();

export function requestIntroReplay(): void {
  replayRequested = true;
  for (const listener of listeners) listener();
}

export function consumeIntroReplay(): boolean {
  const requested = replayRequested;
  replayRequested = false;
  return requested;
}

export function onIntroReplay(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
