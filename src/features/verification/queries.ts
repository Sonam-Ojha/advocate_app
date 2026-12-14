/**
 * Verification hooks (Phase 16, advocates): GET account/verification, POST account/verification (multipart: roll details +
 * `documents[i][file]`, `documents[i][kind]`), POST …/documents (when the reviewer asked for more), POST …/cancel. Every
 * write returns the whole state, which replaces the cache; the dashboard and the signed-in user's verification badge follow it.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/context';
import { appendFile } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { apiRequest } from '@/lib/api/client';

import type { VerificationInput, VerificationState, VerificationUpload } from './types';

export const verificationKeys = {
  state: ['account', 'verification'] as const,
};

/** Path of one of the advocate's own verification files (opened with openProtectedFile). */
export const verificationDocumentPath = (uuid: string) => `/account/verification/documents/${uuid}`;

export function useVerification(enabled = true) {
  return useQuery({ queryKey: verificationKeys.state, queryFn: () => apiRequest<VerificationState>('/account/verification'), enabled, retry: false });
}

function appendDocuments(form: FormData, uploads: VerificationUpload<PickedFile>[]): FormData {
  uploads.forEach((upload, index) => {
    appendFile(form, `documents[${index}][file]`, upload.file);
    form.append(`documents[${index}][kind]`, upload.kind);
  });
  return form;
}

function useVerificationWrite<V>(request: (variables: V) => Promise<VerificationState>) {
  const queryClient = useQueryClient();
  const { user, setUser } = useAuth();
  return useMutation({
    mutationFn: request,
    onSuccess: (state) => {
      queryClient.setQueryData(verificationKeys.state, state);
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (user?.advocate_profile && user.advocate_profile.verification_status !== state.status) {
        setUser({ ...user, advocate_profile: { ...user.advocate_profile, verification_status: state.status } });
      }
    },
  });
}

export function useSubmitVerification() {
  return useVerificationWrite(({ input, uploads }: { input: VerificationInput; uploads: VerificationUpload<PickedFile>[] }) => {
    const form = new FormData();
    form.append('bar_council', input.bar_council.trim());
    form.append('enrollment_number', input.enrollment_number.trim());
    form.append('name_on_roll', input.name_on_roll.trim());
    if (input.enrollment_date) form.append('enrollment_date', input.enrollment_date);
    if (input.note.trim()) form.append('note', input.note.trim());
    return apiRequest<VerificationState>('/account/verification', { method: 'POST', body: appendDocuments(form, uploads) });
  });
}

export function useAddVerificationDocuments() {
  return useVerificationWrite(({ note, uploads }: { note: string; uploads: VerificationUpload<PickedFile>[] }) => {
    const form = new FormData();
    if (note.trim()) form.append('note', note.trim());
    return apiRequest<VerificationState>('/account/verification/documents', { method: 'POST', body: appendDocuments(form, uploads) });
  });
}

export function useCancelVerification() {
  return useVerificationWrite(() => apiRequest<VerificationState>('/account/verification/cancel', { method: 'POST' }));
}
