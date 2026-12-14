import type { Href } from 'expo-router';

/**
 * Links to the community screens (Phase 14, advocates only). The feed is the Community section
 * of the advocate Chat tab; posts live under `/advocate/chat/community/…`.
 */
const href = (path: string) => path as Href;
const base = '/advocate/chat/community';

export const communityRoutes = {
  feed: href('/advocate/chat?tab=community'),
  post: (uuid: string) => href(`${base}/${uuid}`),
  newPost: href(`${base}/new`),
  editPost: (uuid: string) => href(`${base}/${uuid}/edit`),
  advocate: (uuid: string) => href(`${base}/advocates/${uuid}`),
};
