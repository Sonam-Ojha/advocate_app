/** Feedback hooks (Phase 16): GET|POST /feedback, GET /feedback/{uuid}. Query keys under ['feedback']. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type { FeedbackInput, FeedbackItem, FeedbackOptions } from './types';

export const feedbackKeys = {
  all: ['feedback'] as const,
  lists: ['feedback', 'list'] as const,
  list: (page: number) => ['feedback', 'list', page] as const,
  item: (uuid: string) => ['feedback', 'item', uuid] as const,
};

export function useFeedbackList(page: number) {
  return useQuery({
    queryKey: feedbackKeys.list(page),
    queryFn: () => apiRequest<Paginated<FeedbackItem> & { options?: FeedbackOptions }>(`/feedback${queryString({ page })}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useFeedbackItem(uuid: string) {
  return useQuery({ queryKey: feedbackKeys.item(uuid), queryFn: () => apiRequest<FeedbackItem>(`/feedback/${uuid}`), enabled: uuid !== '', retry: false });
}

export function useSendFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FeedbackInput) => apiRequest<FeedbackItem>('/feedback', { method: 'POST', body: input }),
    onSuccess: (item) => {
      queryClient.setQueryData(feedbackKeys.item(item.uuid), item);
      void queryClient.invalidateQueries({ queryKey: feedbackKeys.lists });
    },
  });
}
