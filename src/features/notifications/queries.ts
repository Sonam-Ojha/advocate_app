import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type { NotificationCategory, NotificationChannel, NotificationDelivery, NotificationPreferences } from './types';

export const notificationKeys = {
  preferences: ['account', 'notification-preferences'] as const,
  deliveries: (page: number) => ['account', 'notification-deliveries', page] as const,
};

export function useNotificationPreferences() {
  return useQuery({ queryKey: notificationKeys.preferences, queryFn: () => apiRequest<NotificationPreferences>('/account/notification-preferences') });
}

/** Saves one switch; the response is the full, updated preference list. */
export function useSaveNotificationPreference() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ category, channel, enabled }: { category: NotificationCategory; channel: NotificationChannel; enabled: boolean }) =>
      apiRequest<NotificationPreferences>('/account/notification-preferences', {
        method: 'PUT',
        body: { categories: { [category]: { [channel]: enabled } } },
      }),
    onSuccess: (data) => queryClient.setQueryData(notificationKeys.preferences, data),
  });
}

export function useNotificationDeliveries(page: number) {
  return useQuery({
    queryKey: notificationKeys.deliveries(page),
    queryFn: () => apiRequest<Paginated<NotificationDelivery>>(`/account/notification-deliveries${queryString({ page, per_page: 10 })}`),
    placeholderData: keepPreviousData,
  });
}
