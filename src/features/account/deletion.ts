/**
 * Account deletion request (Phase 16; advocates and clients): GET|POST account/deletion-request ({reason?, confirm:true}),
 * POST account/deletion-request/cancel. The platform team reviews the request; approval deactivates the account — no data
 * is erased automatically (`erases_data` is always false). Mirrors PeoplePayloads::deletionRequest.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';

export type DeletionStatus = 'pending' | 'approved' | 'declined' | 'cancelled';

export interface DeletionRequest {
  uuid: string;
  status: DeletionStatus;
  reason: string | null;
  /** The platform team's answer (e.g. why it was declined). */
  response: string | null;
  requested_at: string | null;
  decided_at: string | null;
  cancelled_at: string | null;
  erases_data: false;
}

/** Error codes of the deletion request (translated as `accountDeletion.errors.<code>`). */
export const DELETION_ERRORS = ['deletion_pending', 'deletion_not_available', 'deletion_closed', 'no_pending_deletion'] as const;

export const deletionKeys = { request: ['account', 'deletion-request'] as const };

export function useDeletionRequest() {
  return useQuery({
    queryKey: deletionKeys.request,
    queryFn: async () => (await apiRequest<{ request: DeletionRequest | null }>('/account/deletion-request')).request,
    retry: false,
  });
}

export function useDeletionActions() {
  const queryClient = useQueryClient();
  const store = (data: { request: DeletionRequest | null }) => queryClient.setQueryData(deletionKeys.request, data.request);
  const request = useMutation({
    mutationFn: (reason: string) =>
      apiRequest<{ request: DeletionRequest }>('/account/deletion-request', { method: 'POST', body: { reason: reason.trim() || null, confirm: true } }),
    onSuccess: store,
  });
  const cancel = useMutation({
    mutationFn: () => apiRequest<{ request: DeletionRequest }>('/account/deletion-request/cancel', { method: 'POST' }),
    onSuccess: store,
  });
  return { request, cancel };
}
