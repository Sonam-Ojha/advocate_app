/**
 * Maps a search result's `link` (type + uuids) onto the app's existing screens (Phase 15, D5),
 * only through the route helpers. Unknown links fall back to the notification mapping.
 */
import type { Href } from 'expo-router';

import { aiRoutes } from '@/features/ai/routes';
import { chatRoutes } from '@/features/chat/routes';
import { communityRoutes } from '@/features/community/routes';
import { documentRoutes } from '@/features/documents/routes';
import { hearingRoutes, taskRoutes } from '@/features/hearings/routes';
import { networkRoutes } from '@/features/network/routes';
import { notificationHref } from '@/features/notifications/push';
import { practiceRoutes } from '@/features/practice/routes';

import type { SearchItem } from './types';

type Role = 'advocate' | 'client';

/** Singular link type ("cases" → "case"). */
function singular(type: string): string {
  if (type === 'library') return 'library';
  return type.endsWith('ies') ? `${type.slice(0, -3)}y` : type.endsWith('s') ? type.slice(0, -1) : type;
}

export function searchHref(item: Pick<SearchItem, 'type' | 'uuid' | 'link'>, role: Role): Href | null {
  const link = item.link ?? { type: item.type };
  const type = singular(link.type ?? item.type);
  const id = (key: string): string | null => {
    const value = link[key];
    return typeof value === 'string' && value ? value : null;
  };
  const own = id(type) ?? id('uuid') ?? item.uuid;
  const caseUuid = id('case');

  switch (type) {
    case 'case':
      return role === 'advocate' ? practiceRoutes.case(own) : practiceRoutes.myCase(own);
    case 'client':
      return role === 'advocate' ? practiceRoutes.client(own) : null;
    case 'hearing':
      if (role === 'advocate') return hearingRoutes.hearing(own);
      return caseUuid ? practiceRoutes.myCase(caseUuid) : null;
    case 'task':
      return role === 'advocate' ? taskRoutes.task(own) : null;
    case 'document':
      return role === 'advocate' ? documentRoutes.document(own) : documentRoutes.myDocument(own);
    case 'note':
      return role === 'advocate' && caseUuid ? (`${practiceRoutes.case(caseUuid) as string}?tab=notes` as Href) : null;
    case 'advocate':
      return role === 'advocate' ? networkRoutes.advocate(own) : null;
    case 'referral':
      return role === 'advocate' ? networkRoutes.referral(own) : null;
    case 'chat':
    case 'conversation':
      return chatRoutes(role).conversation(id('conversation') ?? own);
    case 'group': {
      const conversation = id('conversation');
      if (role !== 'advocate') return null;
      return conversation ? chatRoutes(role).conversation(conversation) : chatRoutes(role).group(own);
    }
    case 'post':
      return role === 'advocate' ? communityRoutes.post(own) : null;
    case 'library':
      return role === 'advocate' ? aiRoutes.library(id('source') ?? id('entry') ?? own, id('section')) : null;
    default:
      return notificationHref(link, role);
  }
}
