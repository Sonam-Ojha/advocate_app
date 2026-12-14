import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';
import { getSelectedPractice } from '@/lib/api/practiceSelection';

import { MIN_QUERY, type SearchOverview, type SearchPage, type SearchType } from './types';

export const searchKeys = {
  all: ['search'] as const,
  overview: (q: string) => ['search', getSelectedPractice(), 'all', q] as const,
  type: (q: string, type: SearchType) => ['search', getSelectedPractice(), type, q] as const,
};

const PER_PAGE = 15;

function params(q: string, type?: SearchType, page?: number): string {
  const search = new URLSearchParams({ q });
  if (type) search.set('type', type);
  if (page) {
    search.set('page', String(page));
    search.set('per_page', String(PER_PAGE));
  }
  return search.toString();
}

/** Up to five results per group (no type). */
export function useSearchOverview(q: string, enabled: boolean) {
  return useQuery({
    queryKey: searchKeys.overview(q),
    queryFn: () => apiRequest<SearchOverview>(`/search?${params(q)}`),
    enabled: enabled && q.trim().length >= MIN_QUERY,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  });
}

/** One type, page by page ("Load more"). */
export function useSearchType(q: string, type: SearchType | null) {
  return useInfiniteQuery({
    queryKey: searchKeys.type(q, type ?? 'cases'),
    queryFn: ({ pageParam }) => apiRequest<SearchPage>(`/search?${params(q, type ?? 'cases', pageParam)}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.page < last.pagination.last_page ? last.pagination.page + 1 : undefined),
    enabled: type !== null && q.trim().length >= MIN_QUERY,
    retry: false,
    staleTime: 30_000,
  });
}
