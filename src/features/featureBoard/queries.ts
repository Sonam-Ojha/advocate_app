/** Feature board hooks (Phase 18, D7): GET /feature-board, POST / DELETE …/{uuid}/vote. Query keys under ['feature-board']. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';

import type { BoardItem, BoardPage, BoardStatus } from './types';

export const featureBoardKeys = {
  all: ['feature-board'] as const,
  list: (params: object) => ['feature-board', 'list', params] as const,
};

export function useFeatureBoard(params: { status: BoardStatus | ''; sort: 'top' | 'new'; page: number }) {
  const search = new URLSearchParams({ sort: params.sort, page: String(params.page), per_page: '20' });
  if (params.status) search.set('status', params.status);
  return useQuery({
    queryKey: featureBoardKeys.list(params),
    queryFn: () => apiRequest<BoardPage>(`/feature-board?${search.toString()}`),
    placeholderData: keepPreviousData,
  });
}

export function useBoardVote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, vote }: { uuid: string; vote: boolean }) => apiRequest<BoardItem>(`/feature-board/${uuid}/vote`, { method: vote ? 'POST' : 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: featureBoardKeys.all }),
  });
}

/** `2027-03` → "March 2027" in the reader's language (built from the parts: no time-zone shift). */
export function formatMonth(value: string | null, language: string | undefined): string {
  if (!value) return '';
  const [year, month] = value.split('-').map(Number);
  if (!year || !month) return value;
  return new Intl.DateTimeFormat(language?.startsWith('hi') ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, 1));
}
