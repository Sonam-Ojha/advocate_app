/**
 * Chat hooks (Phase 14). Contract: docs/MESSAGING_AND_COMMUNITY.md. Everything lives under
 * ['chat', …]; real-time events and sent messages are merged into the same cache
 * (`merge.ts`), and every write refreshes what it changes.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { appendFile } from '@/features/documents/files';
import type { PickedFile } from '@/features/documents/types';
import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';
import { realtimeSocketId, useRealtimeState } from '@/lib/realtime';

import { applyReceipts, mergeMessages } from './merge';
import type {
  BlockedPerson,
  ChatContact,
  ChatSettings,
  Conversation,
  ConversationDetail,
  GroupInput,
  GroupInvitation,
  GroupRequest,
  InboxFilter,
  InboxPage,
  MediaItem,
  Message,
  MessagePage,
  MuteChoice,
  PublicGroup,
  ReportReason,
  ReportSubject,
  SearchHit,
  UnreadCounts,
} from './types';

export const chatKeys = {
  all: ['chat'] as const,
  inboxAll: ['chat', 'inbox'] as const,
  inbox: (filter: InboxFilter, q: string, page: number) => ['chat', 'inbox', filter, q, page] as const,
  unread: ['chat', 'unread'] as const,
  conversation: (uuid: string) => ['chat', 'conversation', uuid] as const,
  messages: (uuid: string) => ['chat', 'messages', uuid] as const,
  contacts: (q: string) => ['chat', 'contacts', q] as const,
  settings: ['chat', 'settings'] as const,
  blocks: ['chat', 'blocks'] as const,
  media: (uuid: string, kind: string) => ['chat', 'media', uuid, kind] as const,
  search: (q: string) => ['chat', 'search', q] as const,
  discover: (q: string, page: number) => ['chat', 'discover', q, page] as const,
  group: (uuid: string) => ['chat', 'group', uuid] as const,
  requests: (uuid: string) => ['chat', 'requests', uuid] as const,
  invitations: ['chat', 'invitations'] as const,
};

/** Refresh interval of the open conversation while real-time is off (and the app is in front). */
export const POLL_MS = 20_000;
/** Messages per page in a conversation. */
export const PAGE_SIZE = 30;

/** True while the app is in the foreground. */
export function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    return () => subscription.remove();
  }, []);
  return active;
}

/** Polling interval when real-time is not connected, only while the app is active. */
export function usePollInterval(): number | false {
  const { status } = useRealtimeState();
  const active = useAppActive();
  return status === 'connected' || !active ? false : POLL_MS;
}

function invalidateInbox(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll }),
    queryClient.invalidateQueries({ queryKey: chatKeys.unread }),
  ]);
}

// ── Inbox ─────────────────────────────────────────────────────────────────

export function useInbox(params: { filter: InboxFilter; q: string; page: number }, enabled = true) {
  const refetchInterval = usePollInterval();
  return useQuery({
    queryKey: chatKeys.inbox(params.filter, params.q, params.page),
    queryFn: () => apiRequest<InboxPage>(`/chat/conversations${queryString({ filter: params.filter, q: params.q, page: params.page })}`),
    placeholderData: keepPreviousData,
    refetchInterval: refetchInterval === false ? false : refetchInterval * 3,
    enabled,
    retry: false,
  });
}

/** Unread conversations and messages (the Chat tab badge; archived excluded). */
export function useChatUnread(enabled = true) {
  return useQuery({
    queryKey: chatKeys.unread,
    queryFn: () => apiRequest<UnreadCounts>('/chat/unread'),
    enabled,
    retry: false,
    staleTime: 15_000,
  });
}

export function useContacts(q: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.contacts(q),
    queryFn: () => apiRequest<{ items: ChatContact[] }>(`/chat/contacts${queryString({ q })}`),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  });
}

export function useMessageSearch(q: string) {
  return useQuery({
    queryKey: chatKeys.search(q),
    queryFn: () => apiRequest<{ items: SearchHit[] }>(`/chat/search${queryString({ q })}`),
    enabled: q.trim().length >= 2,
    retry: false,
  });
}

/** Opens (or finds) the one direct conversation with a person. */
export function useStartDirect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (user: string) => apiRequest<Conversation>('/chat/conversations/direct', { method: 'POST', body: { user } }),
    onSuccess: () => invalidateInbox(queryClient),
  });
}

/** The case thread: advocates in the selected practice (`X-Practice`), clients through their portal. */
export function useCaseConversation(role: 'advocate' | 'client') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (caseUuid: string) =>
      apiRequest<Conversation>(role === 'advocate' ? `/chat/cases/${caseUuid}/conversation` : `/chat/my-cases/${caseUuid}/conversation`, { method: 'POST' }),
    onSuccess: () => invalidateInbox(queryClient),
  });
}

// ── One conversation ──────────────────────────────────────────────────────

export function useConversation(uuid: string) {
  return useQuery({
    queryKey: chatKeys.conversation(uuid),
    queryFn: () => apiRequest<ConversationDetail>(`/chat/conversations/${uuid}`),
    enabled: uuid !== '',
    retry: false,
  });
}

/**
 * Latest messages, merged into what is already cached: the newest page replaces the copies it
 * holds (edits, deletions, reactions, ticks) and a gap since the last cached message is filled
 * with `after=` (after a reconnect or while polling).
 */
export async function loadMessages(queryClient: QueryClient, uuid: string): Promise<MessagePage> {
  const base = `/chat/conversations/${uuid}/messages`;
  const latest = await apiRequest<MessagePage>(`${base}${queryString({ limit: PAGE_SIZE })}`);
  const cached = queryClient.getQueryData<MessagePage>(chatKeys.messages(uuid));
  if (!cached || cached.items.length === 0) return { ...latest, items: applyReceipts(latest.items, latest.receipts) };

  let items = cached.items;
  const last = cached.items[cached.items.length - 1];
  const overlaps = latest.items.some((m) => m.uuid === last.uuid) || latest.items.length < PAGE_SIZE;
  if (!overlaps) {
    // More than one page arrived since: fetch everything after the last message we have.
    let after = last.uuid;
    for (let round = 0; round < 10; round += 1) {
      const page = await apiRequest<MessagePage>(`${base}${queryString({ after, limit: 100 })}`);
      items = mergeMessages(items, page.items);
      if (!page.has_more || page.items.length === 0) break;
      after = page.items[page.items.length - 1].uuid;
    }
  }
  items = mergeMessages(items, latest.items);
  return { items: applyReceipts(items, latest.receipts), has_more: cached.has_more, receipts: latest.receipts };
}

export function useMessages(uuid: string) {
  const queryClient = useQueryClient();
  const refetchInterval = usePollInterval();
  return useQuery({
    queryKey: chatKeys.messages(uuid),
    queryFn: () => loadMessages(queryClient, uuid),
    enabled: uuid !== '',
    refetchInterval,
    retry: false,
  });
}

/** Older messages (scrolling up): `before` the first one we have. */
export function useLoadOlder(uuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const cached = queryClient.getQueryData<MessagePage>(chatKeys.messages(uuid));
      const first = cached?.items[0];
      if (!cached || !first) return null;
      return apiRequest<MessagePage>(`/chat/conversations/${uuid}/messages${queryString({ before: first.uuid, limit: PAGE_SIZE })}`);
    },
    onSuccess: (page) => {
      if (!page) return;
      queryClient.setQueryData<MessagePage>(chatKeys.messages(uuid), (current) =>
        current ? { ...current, items: mergeMessages(current.items, page.items), has_more: page.has_more } : page,
      );
    },
  });
}

/** Builds the multipart body of a message (also used by the offline queue). */
export function messageForm(input: {
  body: string;
  client_message_id: string;
  reply_to?: string | null;
  files?: PickedFile[];
  voice?: { duration: number } | null;
}): FormData {
  const form = new FormData();
  if (input.body.trim() !== '') form.append('body', input.body);
  form.append('client_message_id', input.client_message_id);
  if (input.reply_to) form.append('reply_to', input.reply_to);
  if (input.voice) {
    form.append('voice', '1');
    form.append('duration', String(Math.max(0, Math.round(input.voice.duration))));
  }
  for (const file of input.files ?? []) appendFile(form, 'files[]', file);
  return form;
}

export function postMessage(conversation: string, form: FormData) {
  return apiRequest<Message>(`/chat/conversations/${conversation}/messages`, { method: 'POST', body: form });
}

/** Puts a message the server returned (or sent through real-time) into the cache. */
export function storeMessage(queryClient: QueryClient, conversation: string, message: Message) {
  queryClient.setQueryData<MessagePage>(chatKeys.messages(conversation), (current) =>
    current ? { ...current, items: mergeMessages(current.items, [message]) } : { items: [message], has_more: false, receipts: null },
  );
}

/** Marks the conversation read up to a message (or the latest) and clears its badge at once. */
export function useMarkRead(uuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (message: string | null) =>
      apiRequest<{ unread_count: number; unread: UnreadCounts }>(`/chat/conversations/${uuid}/read`, { method: 'POST', body: message ? { message } : {} }),
    onSuccess: (result) => {
      queryClient.setQueryData(chatKeys.unread, result.unread);
      queryClient.setQueriesData<InboxPage>({ queryKey: chatKeys.inboxAll }, (page) =>
        page ? { ...page, items: page.items.map((c) => (c.uuid === uuid ? { ...c, unread_count: result.unread_count } : c)) } : page,
      );
    },
  });
}

/** Tells the sender their message reached this device (ticks); errors are ignored. */
export function markDelivered(conversation: string, message: string) {
  return apiRequest<null>(`/chat/conversations/${conversation}/delivered`, { method: 'POST', body: { message } }).catch(() => null);
}

/** "Typing…" for the others (throttled by the caller; the API allows 30 a minute). */
export function sendTyping(conversation: string) {
  const socket = realtimeSocketId();
  return apiRequest<null>(`/chat/conversations/${conversation}/typing`, {
    method: 'POST',
    headers: socket ? { 'X-Socket-ID': socket } : undefined,
  }).catch(() => null);
}

export function sendHeartbeat() {
  return apiRequest<null>('/chat/heartbeat', { method: 'POST' }).catch(() => null);
}

export function useConversationSettings(uuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { pinned?: boolean; archived?: boolean; mute?: MuteChoice | null }) =>
      apiRequest<Conversation>(`/chat/conversations/${uuid}/settings`, { method: 'PATCH', body: input }),
    onSuccess: (conversation) => {
      queryClient.setQueryData<ConversationDetail>(chatKeys.conversation(uuid), (current) => (current ? { ...current, ...conversation } : current));
      return invalidateInbox(queryClient);
    },
  });
}

export function useMedia(uuid: string, kind: 'image' | 'document' | 'audio', page: number) {
  return useQuery({
    queryKey: [...chatKeys.media(uuid, kind), page],
    queryFn: () => apiRequest<Paginated<MediaItem>>(`/chat/conversations/${uuid}/media${queryString({ kind, page })}`),
    placeholderData: keepPreviousData,
    enabled: uuid !== '',
    retry: false,
  });
}

// ── Message actions ───────────────────────────────────────────────────────

export function useMessageActions(conversation: string) {
  const queryClient = useQueryClient();
  const store = (message: Message) => storeMessage(queryClient, conversation, message);
  const refreshDetail = () => queryClient.invalidateQueries({ queryKey: chatKeys.conversation(conversation) });
  const edit = useMutation({
    mutationFn: ({ uuid, body }: { uuid: string; body: string }) => apiRequest<Message>(`/chat/messages/${uuid}`, { method: 'PATCH', body: { body } }),
    onSuccess: store,
  });
  const remove = useMutation({
    mutationFn: (uuid: string) => apiRequest<null>(`/chat/messages/${uuid}`, { method: 'DELETE' }),
    onSuccess: (_data, uuid) => {
      queryClient.setQueryData<MessagePage>(chatKeys.messages(conversation), (current) =>
        current
          ? { ...current, items: current.items.map((m) => (m.uuid === uuid ? { ...m, deleted: true, body: null, attachments: [], reactions: [] } : m)) }
          : current,
      );
      void invalidateInbox(queryClient);
      void refreshDetail();
    },
  });
  const react = useMutation({
    mutationFn: ({ uuid, emoji }: { uuid: string; emoji: string | null }) =>
      apiRequest<Message>(`/chat/messages/${uuid}/reactions`, emoji ? { method: 'POST', body: { emoji } } : { method: 'DELETE' }),
    onSuccess: store,
  });
  const pin = useMutation({
    mutationFn: ({ uuid, pinned }: { uuid: string; pinned: boolean }) => apiRequest<Message>(`/chat/messages/${uuid}/pin`, { method: pinned ? 'POST' : 'DELETE' }),
    onSuccess: (message) => {
      store(message);
      void refreshDetail();
    },
  });
  const forward = useMutation({
    mutationFn: ({ uuid, conversations }: { uuid: string; conversations: string[] }) =>
      apiRequest<{ count: number }>(`/chat/messages/${uuid}/forward`, { method: 'POST', body: { conversations } }),
    onSuccess: (_data, variables) => {
      for (const target of variables.conversations) void queryClient.invalidateQueries({ queryKey: chatKeys.messages(target) });
      return invalidateInbox(queryClient);
    },
  });
  return { edit, remove, react, pin, forward };
}

export function useReport() {
  return useMutation({
    mutationFn: (input: { type: ReportSubject; id: string; reason: ReportReason; details?: string | null }) =>
      apiRequest<{ uuid: string }>('/reports', { method: 'POST', body: input }),
  });
}

// ── Settings and blocks ───────────────────────────────────────────────────

export function useChatSettings(enabled = true) {
  return useQuery({ queryKey: chatKeys.settings, queryFn: () => apiRequest<ChatSettings>('/chat/settings'), enabled, retry: false, staleTime: 5 * 60_000 });
}

export function useSaveChatSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<Pick<ChatSettings, 'last_seen_visibility' | 'read_receipts'>>) =>
      apiRequest<ChatSettings>('/chat/settings', { method: 'PUT', body: input }),
    onSuccess: (settings) => queryClient.setQueryData(chatKeys.settings, settings),
  });
}

export function useBlocks() {
  return useQuery({ queryKey: chatKeys.blocks, queryFn: () => apiRequest<{ items: BlockedPerson[] }>('/chat/blocks'), retry: false });
}

export function useBlockActions() {
  const queryClient = useQueryClient();
  const done = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chatKeys.blocks }),
      queryClient.invalidateQueries({ queryKey: ['chat', 'conversation'] }),
    ]);
  const block = useMutation({ mutationFn: (user: string) => apiRequest<null>('/chat/blocks', { method: 'POST', body: { user } }), onSuccess: done });
  const unblock = useMutation({ mutationFn: (user: string) => apiRequest<null>(`/chat/blocks/${user}`, { method: 'DELETE' }), onSuccess: done });
  return { block, unblock };
}

// ── Groups (advocates) ────────────────────────────────────────────────────

export function groupPhotoPath(uuid: string, group: { has_photo: boolean; photo_version: number | null } | null | undefined): string | null {
  if (!group?.has_photo) return null;
  return `/chat/groups/${uuid}/photo${group.photo_version ? `?v=${group.photo_version}` : ''}`;
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: GroupInput) => apiRequest<Conversation>('/chat/groups', { method: 'POST', body: input }),
    onSuccess: () => invalidateInbox(queryClient),
  });
}

export function useDiscoverGroups(q: string, page: number) {
  return useQuery({
    queryKey: chatKeys.discover(q, page),
    queryFn: () => apiRequest<Paginated<PublicGroup>>(`/chat/groups/discover${queryString({ q, page })}`),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function usePublicGroup(uuid: string) {
  return useQuery({ queryKey: chatKeys.group(uuid), queryFn: () => apiRequest<PublicGroup>(`/chat/groups/${uuid}`), enabled: uuid !== '', retry: false });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, message }: { uuid: string; message?: string | null }) =>
      apiRequest<{ status: 'joined' | 'requested' }>(`/chat/groups/${uuid}/join`, { method: 'POST', body: message ? { message } : {} }),
    onSuccess: () => Promise.all([invalidateInbox(queryClient), queryClient.invalidateQueries({ queryKey: ['chat', 'discover'] }), queryClient.invalidateQueries({ queryKey: ['chat', 'group'] })]),
  });
}

export function useGroupInvitations(enabled = true) {
  return useQuery({
    queryKey: chatKeys.invitations,
    queryFn: () => apiRequest<{ items: GroupInvitation[] }>('/chat/group-invitations'),
    enabled,
    retry: false,
  });
}

export function useAnswerInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, accept }: { uuid: string; accept: boolean }) =>
      apiRequest<{ conversation: string | null }>(`/chat/group-invitations/${uuid}`, { method: 'POST', body: { accept } }),
    onSuccess: () => Promise.all([invalidateInbox(queryClient), queryClient.invalidateQueries({ queryKey: chatKeys.invitations })]),
  });
}

export function useGroupRequests(uuid: string, enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.requests(uuid),
    queryFn: () => apiRequest<{ items: GroupRequest[] }>(`/chat/groups/${uuid}/requests`),
    enabled: enabled && uuid !== '',
    retry: false,
  });
}

/** Group administration: edit, photo, invite, requests, roles, removal, leave, transfer. */
export function useGroupAdmin(uuid: string) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chatKeys.conversation(uuid) }),
      queryClient.invalidateQueries({ queryKey: chatKeys.requests(uuid) }),
      queryClient.invalidateQueries({ queryKey: chatKeys.messages(uuid) }),
      invalidateInbox(queryClient),
    ]);
  const update = useMutation({
    mutationFn: (input: Partial<Omit<GroupInput, 'members' | 'chamber'>>) => apiRequest<Conversation>(`/chat/groups/${uuid}`, { method: 'PATCH', body: input }),
    onSuccess: refresh,
  });
  const photo = useMutation({
    mutationFn: (file: PickedFile | null) => {
      if (!file) return apiRequest<unknown>(`/chat/groups/${uuid}/photo`, { method: 'DELETE' });
      const form = new FormData();
      appendFile(form, 'photo', file);
      return apiRequest<unknown>(`/chat/groups/${uuid}/photo`, { method: 'POST', body: form });
    },
    onSuccess: refresh,
  });
  const invite = useMutation({
    mutationFn: (users: string[]) => apiRequest<{ count: number }>(`/chat/groups/${uuid}/members`, { method: 'POST', body: { users } }),
    onSuccess: refresh,
  });
  const decide = useMutation({
    mutationFn: ({ request, approve }: { request: string; approve: boolean }) =>
      apiRequest<null>(`/chat/groups/${uuid}/requests/${request}`, { method: 'POST', body: { approve } }),
    onSuccess: refresh,
  });
  const setRole = useMutation({
    mutationFn: ({ user, role }: { user: string; role: 'admin' | 'member' }) =>
      apiRequest<null>(`/chat/groups/${uuid}/members/${user}`, { method: 'PATCH', body: { role } }),
    onSuccess: refresh,
  });
  const removeMember = useMutation({
    mutationFn: (user: string) => apiRequest<null>(`/chat/groups/${uuid}/members/${user}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const leave = useMutation({
    mutationFn: () => apiRequest<null>(`/chat/groups/${uuid}/leave`, { method: 'POST' }),
    onSuccess: () => invalidateInbox(queryClient),
  });
  const transfer = useMutation({
    mutationFn: (user: string) => apiRequest<null>(`/chat/groups/${uuid}/transfer`, { method: 'POST', body: { user } }),
    onSuccess: refresh,
  });
  return { update, photo, invite, decide, setRole, removeMember, leave, transfer };
}
