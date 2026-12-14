/** Appeal hooks (Phase 16): GET appeals, GET appeals/appealable, POST appeals, POST appeals/{uuid}/withdraw. Keys under ['appeals']. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type { Appeal, Appealable, AppealSubjectType } from './types';

export const appealKeys = {
  all: ['appeals'] as const,
  list: ['appeals', 'list'] as const,
  appealable: ['appeals', 'appealable'] as const,
};

export function useAppeals() {
  return useQuery({ queryKey: appealKeys.list, queryFn: () => apiRequest<Paginated<Appeal>>('/appeals'), retry: false });
}

export function useAppealable() {
  return useQuery({ queryKey: appealKeys.appealable, queryFn: () => apiRequest<Appealable>('/appeals/appealable'), retry: false });
}

export function useAppealActions() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: appealKeys.all });
  const create = useMutation({
    mutationFn: (input: { subject_type: AppealSubjectType; subject: string; statement: string }) => apiRequest<Appeal>('/appeals', { method: 'POST', body: input }),
    onSuccess: refresh,
  });
  const withdraw = useMutation({
    mutationFn: (uuid: string) => apiRequest<Appeal>(`/appeals/${uuid}/withdraw`, { method: 'POST' }),
    onSuccess: refresh,
  });
  return { create, withdraw };
}
