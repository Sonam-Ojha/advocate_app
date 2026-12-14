/**
 * In-app notifications of the signed-in person (any role): the header bell and the
 * notifications screen. Backend: App\Http\Controllers\Api\V1\Account\NotificationController
 * (titles and bodies come translated; `meta.unread_count` is the bell's number).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAppActive } from '@/features/chat/queries';
import { apiEnvelope } from '@/lib/api/client';
import i18n from '@/lib/i18n';

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  /** Where a tap leads: `type` + uuids (same shape as push data), or null. */
  link: Record<string, string> | null;
  read: boolean;
  created_at: string | null;
}

export interface NotificationInbox {
  items: AppNotification[];
  unread: number;
}

export const notificationInboxKey = ['account', 'notifications'] as const;

function unreadOf(meta: Record<string, unknown>): number {
  const value = Number(meta.unread_count ?? 0);
  return Number.isFinite(value) ? value : 0;
}

export function useNotificationInbox(enabled = true) {
  const active = useAppActive();
  const queryClient = useQueryClient();
  // Titles and bodies arrive translated for the request's language: fetch them again when it changes.
  useEffect(() => {
    const refresh = () => void queryClient.invalidateQueries({ queryKey: notificationInboxKey });
    i18n.on('languageChanged', refresh);
    return () => i18n.off('languageChanged', refresh);
  }, [queryClient]);
  return useQuery({
    queryKey: notificationInboxKey,
    queryFn: async (): Promise<NotificationInbox> => {
      const envelope = await apiEnvelope<AppNotification[]>('/account/notifications');
      return { items: Array.isArray(envelope.data) ? envelope.data : [], unread: unreadOf(envelope.meta) };
    },
    enabled,
    retry: false,
    staleTime: 30_000,
    refetchInterval: active && enabled ? 60_000 : false,
  });
}

export function useNotificationActions() {
  const queryClient = useQueryClient();
  const read = useMutation({
    mutationFn: (id: string) => apiEnvelope<AppNotification>(`/account/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: (envelope, id) =>
      queryClient.setQueryData<NotificationInbox>(notificationInboxKey, (current) =>
        current
          ? { items: current.items.map((item) => (item.id === id ? { ...item, read: true } : item)), unread: unreadOf(envelope.meta) }
          : current,
      ),
  });
  const readAll = useMutation({
    mutationFn: () => apiEnvelope<null>('/account/notifications/read-all', { method: 'POST' }),
    onSuccess: () =>
      queryClient.setQueryData<NotificationInbox>(notificationInboxKey, (current) =>
        current ? { items: current.items.map((item) => ({ ...item, read: true })), unread: 0 } : current,
      ),
  });
  return { read, readAll };
}
