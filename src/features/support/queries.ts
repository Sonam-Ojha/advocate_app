/**
 * Support ticket hooks (Phase 16): GET support/options, GET|POST support/tickets (multipart with up to `max_files` images or
 * PDFs), GET support/tickets/{uuid}, POST …/replies, …/reopen, …/rating. Query keys under ['support']; a write puts the
 * returned ticket in the cache and refreshes the list.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { appendFile } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type { SupportOptions, TicketDetail, TicketInput, TicketStatus, TicketSummary } from './types';

export const supportKeys = {
  all: ['support'] as const,
  options: ['support', 'options'] as const,
  lists: ['support', 'tickets'] as const,
  list: (params: { status: TicketStatus | ''; page: number }) => ['support', 'tickets', params] as const,
  ticket: (uuid: string) => ['support', 'ticket', uuid] as const,
};

/** Path of a ticket file (streamed after the ownership check; opened with openProtectedFile). */
export const attachmentPath = (uuid: string) => `/support/attachments/${uuid}`;

export function useSupportOptions() {
  return useQuery({ queryKey: supportKeys.options, queryFn: () => apiRequest<SupportOptions>('/support/options'), retry: false, staleTime: 10 * 60_000 });
}

export function useTickets(params: { status: TicketStatus | ''; page: number }) {
  return useQuery({
    queryKey: supportKeys.list(params),
    queryFn: () => apiRequest<Paginated<TicketSummary> & { options?: SupportOptions }>(`/support/tickets${queryString({ status: params.status || undefined, page: params.page })}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function useTicket(uuid: string) {
  return useQuery({ queryKey: supportKeys.ticket(uuid), queryFn: () => apiRequest<TicketDetail>(`/support/tickets/${uuid}`), enabled: uuid !== '', retry: false });
}

function withFiles(form: FormData, files: PickedFile[]): FormData {
  for (const file of files) appendFile(form, 'files[]', file);
  return form;
}

function useTicketWrite<V>(request: (variables: V) => Promise<TicketDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (ticket) => {
      queryClient.setQueryData(supportKeys.ticket(ticket.uuid), ticket);
      void queryClient.invalidateQueries({ queryKey: supportKeys.lists });
    },
  });
}

export function useCreateTicket() {
  return useTicketWrite(({ input, files }: { input: TicketInput; files: PickedFile[] }) => {
    const form = new FormData();
    form.append('category', input.category);
    form.append('subject', input.subject);
    form.append('message', input.message);
    return apiRequest<TicketDetail>('/support/tickets', { method: 'POST', body: withFiles(form, files) });
  });
}

export function useReplyTicket(uuid: string) {
  return useTicketWrite(({ message, files }: { message: string; files: PickedFile[] }) => {
    const form = new FormData();
    form.append('message', message);
    return apiRequest<TicketDetail>(`/support/tickets/${uuid}/replies`, { method: 'POST', body: withFiles(form, files) });
  });
}

export function useReopenTicket(uuid: string) {
  return useTicketWrite((message: string) =>
    apiRequest<TicketDetail>(`/support/tickets/${uuid}/reopen`, { method: 'POST', body: { message: message.trim() || null } }),
  );
}

export function useRateTicket(uuid: string) {
  return useTicketWrite(({ score, comment }: { score: number; comment: string }) =>
    apiRequest<TicketDetail>(`/support/tickets/${uuid}/rating`, { method: 'POST', body: { score, comment: comment.trim() || null } }),
  );
}
