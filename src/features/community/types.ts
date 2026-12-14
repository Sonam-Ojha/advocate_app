/**
 * Community types (Phase 14, advocates only). Mirrors `CommunityPayloads` on the server;
 * keep in sync with the web copy in `frontend/src/features/community/types.ts`.
 */
import type { Presence } from '@/features/chat/types';

export const POST_KINDS = ['discussion', 'question', 'knowledge'] as const;
export type PostKind = (typeof POST_KINDS)[number];

export const FEED_SCOPES = ['all', 'following', 'bookmarked', 'mine'] as const;
export type FeedScope = (typeof FEED_SCOPES)[number];

export const FEED_SORTS = ['latest', 'trending', 'top'] as const;
export type FeedSort = (typeof FEED_SORTS)[number];

export interface CommunityCategory {
  uuid: string;
  slug: string;
  name: string;
  position: number;
}

export interface CommunityAuthor {
  uuid: string;
  name: string;
  initials: string;
  role: string | null;
  presence: Presence | null;
  headline: string | null;
  city: string | null;
  verified: boolean;
}

export interface CommunityAttachment {
  uuid: string;
  kind: 'image' | 'document' | 'audio';
  name: string;
  extension: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

export interface CommunityPost {
  uuid: string;
  kind: PostKind;
  title: string;
  body: string;
  truncated: boolean;
  category: CommunityCategory | null;
  author: CommunityAuthor | null;
  mine: boolean;
  status: string;
  removed_reason: string | null;
  like_count: number;
  comment_count: number;
  bookmark_count: number;
  liked: boolean;
  bookmarked: boolean;
  answered: boolean;
  accepted_comment: string | null;
  attachments: CommunityAttachment[];
  edited: boolean;
  created_at: string | null;
  last_activity_at: string | null;
}

export interface CommunityComment {
  uuid: string;
  parent: string | null;
  body: string;
  author: CommunityAuthor | null;
  mine: boolean;
  like_count: number;
  liked: boolean;
  edited: boolean;
  created_at: string | null;
}

export interface CommunityOverview {
  categories: CommunityCategory[];
  guidelines: { text: string | null; version: number };
  limits: { max_title: number; max_body: number; max_comment: number; max_files: number };
  me: CommunityAdvocate | null;
}

export interface CommunityAdvocate extends CommunityAuthor {
  posts: number;
  followers: number;
  following: number;
  followed_by_me: boolean;
  me: boolean;
}

export interface FeedParams {
  category: string;
  kind: PostKind | 'all';
  scope: FeedScope;
  sort: FeedSort;
  q: string;
  page: number;
}

export interface PostInput {
  category: string;
  kind: PostKind;
  title: string;
  body: string;
  no_client_details: boolean;
}
