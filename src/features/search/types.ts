/**
 * Universal search contract (Phase 15, D5; docs/PHASE_15_PLAN.md section 3): GET /search.
 * Keep in sync with the backend and the web copy.
 */
export type SearchType =
  | 'cases'
  | 'clients'
  | 'hearings'
  | 'tasks'
  | 'documents'
  | 'notes'
  | 'advocates'
  | 'referrals'
  | 'chats'
  | 'groups'
  | 'posts'
  | 'library';

export const ADVOCATE_SEARCH_TYPES: SearchType[] = ['cases', 'clients', 'hearings', 'tasks', 'documents', 'notes', 'advocates', 'referrals', 'chats', 'groups', 'posts', 'library'];
export const CLIENT_SEARCH_TYPES: SearchType[] = ['cases', 'hearings', 'documents', 'chats'];

/** Where a result leads: `type` plus the uuids it needs (same idea as notification links). */
export type SearchLink = { type: string } & Record<string, string>;

export interface SearchItem {
  type: SearchType;
  uuid: string;
  title: string;
  subtitle: string | null;
  meta: Record<string, unknown>;
  link: SearchLink;
}

export interface SearchGroup {
  type: SearchType;
  total: number;
  items: SearchItem[];
}

/** Without `type`: up to five results per group. */
export interface SearchOverview {
  query: string;
  groups: SearchGroup[];
}

/** With `type`: one page of that type. */
export interface SearchPage {
  query: string;
  type: SearchType;
  items: SearchItem[];
  pagination: { page: number; per_page: number; total: number; last_page: number };
}

export const MIN_QUERY = 2;
export const MAX_QUERY = 100;
