/**
 * Account deletion (advocates and clients): POST account/deletion-request ({reason?, confirm:true}) closes the account at
 * once — it is deactivated and signed out everywhere; no data is erased. Mirrors PeoplePayloads::deletionRequest.
 */
import { useMutation } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';

/** Error codes of the deletion (translated as `accountDeletion.errors.<code>`). */
export const DELETION_ERRORS = ['deletion_not_available'] as const;

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (reason: string) => apiRequest('/account/deletion-request', { method: 'POST', body: { reason: reason.trim() || null, confirm: true } }),
  });
}
