/**
 * Community hooks (Phase 14, advocates only). Contract: docs/MESSAGING_AND_COMMUNITY.md.
 * Query keys under ['community', …]; writes refresh the feed and the open post.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { appendFile } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type { CommunityAdvocate, CommunityComment, CommunityOverview, CommunityPost, FeedParams, PostInput } from './types';

export const communityKeys = {
  all: ['community'] as const,
  overview: ['community', 'overview'] as const,
  feedAll: ['community', 'feed'] as const,
  feed: (params: FeedParams) => ['community', 'feed', params] as const,
  post: (uuid: string) => ['community', 'post', uuid] as const,
  comments: (uuid: string) => ['community', 'comments', uuid] as const,
  advocate: (uuid: string) => ['community', 'advocate', uuid] as const,
};

export function useCommunityOverview(enabled = true) {
  return useQuery({ queryKey: communityKeys.overview, queryFn: () => apiRequest<CommunityOverview>('/community'), enabled, retry: false, staleTime: 5 * 60_000 });
}

export function useFeed(params: FeedParams, enabled = true) {
  return useQuery({
    queryKey: communityKeys.feed(params),
    queryFn: () =>
      apiRequest<Paginated<CommunityPost>>(
        `/community/posts${queryString({
          category: params.category || undefined,
          kind: params.kind === 'all' ? undefined : params.kind,
          scope: params.scope,
          sort: params.sort,
          q: params.q || undefined,
          page: params.page,
        })}`,
      ),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}

export function usePost(uuid: string) {
  return useQuery({ queryKey: communityKeys.post(uuid), queryFn: () => apiRequest<CommunityPost>(`/community/posts/${uuid}`), enabled: uuid !== '', retry: false });
}

export function useComments(uuid: string) {
  return useQuery({
    queryKey: communityKeys.comments(uuid),
    queryFn: () => apiRequest<{ items: CommunityComment[] }>(`/community/posts/${uuid}/comments`),
    enabled: uuid !== '',
    retry: false,
  });
}

export function postForm(input: PostInput, files: PickedFile[]): FormData {
  const form = new FormData();
  form.append('category', input.category);
  form.append('kind', input.kind);
  form.append('title', input.title);
  form.append('body', input.body);
  if (input.no_client_details) form.append('no_client_details', '1');
  for (const file of files) appendFile(form, 'files[]', file);
  return form;
}

/** Create (multipart, with files) or edit a post. The server refuses client or case details. */
export function useSavePost(uuid: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, files }: { input: PostInput; files: PickedFile[] }) =>
      uuid
        ? apiRequest<CommunityPost>(`/community/posts/${uuid}`, { method: 'PATCH', body: { ...input, no_client_details: input.no_client_details ? 1 : 0 } })
        : apiRequest<CommunityPost>('/community/posts', { method: 'POST', body: postForm(input, files) }),
    onSuccess: (post) => {
      queryClient.setQueryData(communityKeys.post(post.uuid), post);
      return queryClient.invalidateQueries({ queryKey: communityKeys.feedAll });
    },
  });
}

/** Like, bookmark, accept, delete for one post (the cache is updated from each answer). */
export function usePostActions(uuid: string) {
  const queryClient = useQueryClient();
  const patch = (changes: Partial<CommunityPost>) =>
    queryClient.setQueryData<CommunityPost>(communityKeys.post(uuid), (current) => (current ? { ...current, ...changes } : current));
  const refreshFeed = () => queryClient.invalidateQueries({ queryKey: communityKeys.feedAll });
  const like = useMutation({
    mutationFn: (on: boolean) => apiRequest<{ liked: boolean; count: number }>(`/community/posts/${uuid}/like`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (result) => {
      patch({ liked: result.liked, like_count: result.count });
      void refreshFeed();
    },
  });
  const bookmark = useMutation({
    mutationFn: (on: boolean) => apiRequest<{ bookmarked: boolean }>(`/community/posts/${uuid}/bookmark`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (result) => {
      patch({ bookmarked: result.bookmarked });
      void refreshFeed();
    },
  });
  const accept = useMutation({
    mutationFn: (comment: string | null) => apiRequest<CommunityPost>(`/community/posts/${uuid}/accept`, { method: 'POST', body: { comment } }),
    onSuccess: (post) => {
      queryClient.setQueryData(communityKeys.post(uuid), post);
      void refreshFeed();
    },
  });
  const remove = useMutation({
    mutationFn: () => apiRequest<null>(`/community/posts/${uuid}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: communityKeys.post(uuid) });
      return refreshFeed();
    },
  });
  return { like, bookmark, accept, remove };
}

export function useCommentActions(post: string) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: communityKeys.comments(post) }),
      queryClient.invalidateQueries({ queryKey: communityKeys.post(post) }),
      queryClient.invalidateQueries({ queryKey: communityKeys.feedAll }),
    ]);
  const create = useMutation({
    mutationFn: ({ body, parent }: { body: string; parent: string | null }) =>
      apiRequest<CommunityComment>(`/community/posts/${post}/comments`, { method: 'POST', body: { body, parent } }),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ uuid, body }: { uuid: string; body: string }) => apiRequest<CommunityComment>(`/community/comments/${uuid}`, { method: 'PATCH', body: { body } }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/community/comments/${uuid}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const like = useMutation({
    mutationFn: ({ uuid, on }: { uuid: string; on: boolean }) => apiRequest<{ liked: boolean; count: number }>(`/community/comments/${uuid}/like`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (result, { uuid }) =>
      queryClient.setQueryData<{ items: CommunityComment[] }>(communityKeys.comments(post), (current) =>
        current ? { items: current.items.map((c) => (c.uuid === uuid ? { ...c, liked: result.liked, like_count: result.count } : c)) } : current,
      ),
  });
  return { create, update, remove, like };
}

export function useAdvocateProfile(uuid: string) {
  return useQuery({ queryKey: communityKeys.advocate(uuid), queryFn: () => apiRequest<CommunityAdvocate>(`/community/advocates/${uuid}`), enabled: uuid !== '', retry: false });
}

export function useFollow(uuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => apiRequest<CommunityAdvocate>(`/community/advocates/${uuid}/follow`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (advocate) => {
      queryClient.setQueryData(communityKeys.advocate(uuid), advocate);
      return queryClient.invalidateQueries({ queryKey: communityKeys.feedAll });
    },
  });
}
