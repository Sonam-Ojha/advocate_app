/**
 * Announcement hooks (Phase 16): GET /announcements (the live ones meant for me, not dismissed), POST …/seen,
 * …/acknowledge and …/dismiss. Query keys under ['announcements'].
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';

import type { Announcement } from './types';

export const announcementKeys = {
  all: ['announcements'] as const,
};

export function useAnnouncements(enabled = true) {
  return useQuery({
    queryKey: announcementKeys.all,
    queryFn: async () => (await apiRequest<{ items: Announcement[] }>('/announcements')).items ?? [],
    enabled,
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function useAnnouncementActions() {
  const queryClient = useQueryClient();
  const replace = (updated: Announcement) =>
    queryClient.setQueryData<Announcement[]>(announcementKeys.all, (items) => items?.map((item) => (item.uuid === updated.uuid ? updated : item)));
  const seen = useMutation({
    mutationFn: (uuid: string) => apiRequest<Announcement>(`/announcements/${uuid}/seen`, { method: 'POST' }),
    onSuccess: replace,
  });
  const acknowledge = useMutation({
    mutationFn: (uuid: string) => apiRequest<Announcement>(`/announcements/${uuid}/acknowledge`, { method: 'POST' }),
    onSuccess: replace,
  });
  const dismiss = useMutation({
    mutationFn: async (uuid: string) => {
      await apiRequest<null>(`/announcements/${uuid}/dismiss`, { method: 'POST' });
      return uuid;
    },
    onSuccess: (uuid) => queryClient.setQueryData<Announcement[]>(announcementKeys.all, (items) => items?.filter((item) => item.uuid !== uuid)),
  });
  return { seen, acknowledge, dismiss };
}
