import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor as waitForHook } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import ChatLayout from '@/app/advocate/chat/_layout';
import AdvocateChatHome from '@/app/advocate/chat/index';
import AdvocateNewPost from '@/app/advocate/chat/community/new';
import type { AuthUser } from '@/features/auth/types';
import { allPending, attachOutbox, clearOutbox, enqueueMessage, retryPending } from '@/features/chat/outbox';
import { chatKeys } from '@/features/chat/queries';
import { applyConversationEvent, applyInboxEvent, useConversationEvents } from '@/features/chat/realtime';
import type { Conversation, InboxPage, Message, MessagePage } from '@/features/chat/types';
import { connectRealtime, disconnectRealtime, setRealtimeFactory, type RealtimeChannel, type RealtimeClient } from '@/lib/realtime';
import * as deviceLayout from '@/navigation/deviceLayout';
import { makeUser, rootLayoutFor } from '@/test/utils';

jest.mock('@/features/documents/files', () => ({
  openProtectedFile: jest.fn(() => Promise.resolve()),
  pickDocuments: jest.fn(() => Promise.resolve(null)),
  pickImages: jest.fn(() => Promise.resolve(null)),
  takePhoto: jest.fn(() => Promise.resolve(null)),
  appendFile: jest.fn(),
}));

// ── API stub ─────────────────────────────────────────────────────────────

type Result = { status?: number; body: unknown } | undefined;
const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });

function mockApi(handler: (request: { method: string; path: string; search: URLSearchParams }) => Result): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const result = handler({ method, path, search: url.searchParams });
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

// ── Fixtures ─────────────────────────────────────────────────────────────

const ME = '00000000-0000-4000-8000-000000000001';

function conversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    uuid: 'c1',
    type: 'direct',
    title: 'Meera Nair',
    initials: 'MN',
    other: { uuid: 'u2', name: 'Meera Nair', initials: 'MN', role: 'client', presence: { online: true, last_seen_at: null } },
    case: null,
    group: null,
    unread_count: 0,
    muted: false,
    muted_until: null,
    archived: false,
    pinned: false,
    last_message: {
      uuid: 'm-last',
      type: 'text',
      text: 'See you at the hearing',
      deleted: false,
      mine: false,
      sender_name: 'Meera Nair',
      attachment_kind: null,
      system: null,
      created_at: '2026-12-11T09:00:00+00:00',
    },
    last_message_at: '2026-12-11T09:00:00+00:00',
    closed: false,
    created_at: '2026-12-01T09:00:00+00:00',
    ...overrides,
  };
}

function message(overrides: Partial<Message> = {}): Message {
  return {
    uuid: 'm1',
    client_message_id: null,
    type: 'text',
    body: 'Hello',
    deleted: false,
    edited: false,
    forwarded: false,
    announcement: false,
    pinned: false,
    system: null,
    sender: { uuid: 'u2', name: 'Meera Nair', initials: 'MN', role: 'client', presence: null },
    reply_to: null,
    attachments: [],
    reactions: [],
    status: null,
    created_at: '2026-12-11T09:00:00+00:00',
    edited_at: null,
    ...overrides,
  };
}

const inbox = (items: Conversation[]): InboxPage => ({
  items,
  pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 },
  unread: { conversations: items.filter((item) => item.unread_count > 0).length, messages: items.reduce((sum, item) => sum + item.unread_count, 0) },
});

const stub = (label: string) =>
  function Stub() {
    return <Text>{label}</Text>;
  };

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': stub('welcome-stub'),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': stub('home-stub'),
    'advocate/cases': stub('cases-stub'),
    'advocate/clients': stub('clients-stub'),
    'advocate/hearings': stub('hearings-stub'),
    'advocate/documents': stub('documents-stub'),
    'advocate/settings': stub('settings-stub'),
    'advocate/chat/_layout': ChatLayout,
    'advocate/chat/index': AdvocateChatHome,
    'advocate/chat/new': stub('new-chat-stub'),
    'advocate/chat/[uuid]/index': stub('conversation-stub'),
    'advocate/chat/community/new': AdvocateNewPost,
  };
}

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });

afterEach(() => {
  clearOutbox();
  disconnectRealtime();
  setRealtimeFactory(null);
  jest.restoreAllMocks();
});

// ── Inbox ────────────────────────────────────────────────────────────────

describe('chat inbox', () => {
  it('lists conversations with an unread badge only where there are unread messages', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(390, 844));
    const items = [
      conversation({ uuid: 'c1', unread_count: 3, title: 'Meera Nair' }),
      conversation({ uuid: 'c2', title: 'Rohan Gupta', unread_count: 0, pinned: true, other: null, initials: 'RG' }),
    ];
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chat/conversations') return ok(inbox(items));
      if (method === 'GET' && path === '/chat/unread') return ok({ conversations: 1, messages: 3 });
      if (method === 'POST' && path.endsWith('/delivered')) return ok(null);
      if (method === 'POST' && path === '/chat/heartbeat') return ok(null);
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/chat' });

    const first = await screen.findByTestId('conversation-c1');
    expect(within(first).getByText('Meera Nair')).toBeTruthy();
    expect(within(first).getByText('See you at the hearing')).toBeTruthy();
    expect(within(screen.getByTestId('unread-c1')).getByText('3')).toBeTruthy();
    expect(screen.queryByTestId('unread-c2')).toBeNull();
    expect(screen.getByTestId('online-c1')).toBeTruthy();
    // The three sections for advocates in the dark hero, with the "+" for a new chat and the unread summary.
    expect(screen.getByTestId('chat-sections')).toBeTruthy();
    expect(screen.getByTestId('chat-hero-action').props.accessibilityLabel).toBe('New chat');
    expect(screen.getByTestId('chat-hero-subtitle')).toHaveTextContent('3 unread from Meera Nair');
    expect(screen.queryByTestId('fab-action')).toBeNull();

    await fireEvent.press(first);
    await waitFor(() => expect(screen).toHavePathname('/advocate/chat/c1'));
  });

  it('shows the list and the open conversation side by side on a tablet', async () => {
    jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(1024, 768));
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/chat/conversations') return ok(inbox([conversation({ uuid: 'c1' })]));
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/chat' });

    expect(await screen.findByTestId('conversation-c1')).toBeTruthy();
    expect(screen.getByText('Choose a conversation')).toBeTruthy();
    // On a tablet the new-chat button is in the list header, not floating.
    expect(screen.getByTestId('new-chat-header')).toBeTruthy();
    expect(screen.queryByTestId('fab-action')).toBeNull();
  });
});

// ── Offline queue ────────────────────────────────────────────────────────

describe('offline message queue', () => {
  it('retries a failed message with the same client_message_id', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    attachOutbox(queryClient);
    const sentIds: string[] = [];
    const original = FormData.prototype.append;
    jest.spyOn(FormData.prototype, 'append').mockImplementation(function (this: FormData, key: string, value: unknown, ...rest: unknown[]) {
      if (key === 'client_message_id') sentIds.push(String(value));
      return (original as (...args: unknown[]) => void).call(this, key, value, ...rest);
    });

    // No connection: the first attempt fails as a network failure.
    global.fetch = jest.fn(() => Promise.reject(new TypeError('Network request failed'))) as unknown as typeof fetch;
    const item = enqueueMessage({ conversation: 'c1', body: 'Draft reply' });
    await waitForHook(() => expect(allPending()[0]?.state).toBe('failed'));
    expect(allPending()[0].error).toBe('network');

    // Retry: same id, and the stored message replaces the pending one.
    mockApi(({ method, path }) =>
      method === 'POST' && path === '/chat/conversations/c1/messages'
        ? ok(message({ uuid: 'm9', body: 'Draft reply', client_message_id: item.client_message_id, sender: { uuid: ME, name: 'Test User', initials: 'TU', role: 'advocate', presence: null }, status: 'sent' }), 201)
        : path.startsWith('/chat/conversations')
          ? ok(inbox([]))
          : undefined,
    );
    await act(() => retryPending(item.client_message_id));

    expect(sentIds).toEqual([item.client_message_id, item.client_message_id]);
    expect(allPending()).toHaveLength(0);
    expect(queryClient.getQueryData<MessagePage>(chatKeys.messages('c1'))?.items.map((m) => m.uuid)).toEqual(['m9']);
  });
});

// ── Real-time merge ──────────────────────────────────────────────────────

class FakeChannel implements RealtimeChannel {
  handlers = new Map<string, (payload: unknown) => void>();
  listen(event: string, callback: (payload: unknown) => void) {
    this.handlers.set(event, callback);
    return this;
  }
  stopListening(event: string) {
    this.handlers.delete(event);
    return this;
  }
  emit(event: string, payload: unknown) {
    this.handlers.get(event)?.(payload);
  }
}

function fakeRealtime() {
  const channels = new Map<string, FakeChannel>();
  let onState: (state: string) => void = () => undefined;
  const client: RealtimeClient = {
    private: (name) => {
      const channel = channels.get(name) ?? new FakeChannel();
      channels.set(name, channel);
      return channel;
    },
    leave: (name) => channels.delete(name),
    disconnect: jest.fn(),
    socketId: () => 'socket-1',
    onStateChange: (callback) => {
      onState = callback;
    },
  };
  setRealtimeFactory(() => client);
  connectRealtime({ key: 'test', host: 'localhost', port: 6001, tls: false, authEndpoint: 'http://localhost/api/v1/broadcasting/auth' });
  return { channels, connected: () => onState('connected') };
}

describe('real-time merge', () => {
  it('merges events into the cached conversation without duplicates', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const mine = message({ uuid: 'm1', client_message_id: 'cid-1', sender: { uuid: ME, name: 'Me', initials: 'ME', role: 'advocate', presence: null }, status: 'sent' });
    queryClient.setQueryData<MessagePage>(chatKeys.messages('c1'), { items: [mine], has_more: false, receipts: null });
    const realtime = fakeRealtime();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    const hook = await renderHook(() => useConversationEvents('c1', ME, true), { wrapper });
    await act(async () => realtime.connected());
    const channel = realtime.channels.get('conversation.c1');
    expect(channel).toBeDefined();

    const incoming = message({ uuid: 'm2', body: 'Received, thanks', created_at: '2026-12-11T09:05:00+00:00', status: 'read' });
    await act(async () => {
      channel?.emit('.typing', { user: 'u2', name: 'Meera Nair' });
    });
    expect(hook.result.current).toBe('Meera Nair');
    await act(async () => {
      channel?.emit('.message.sent', { message: incoming });
      channel?.emit('.message.sent', { message: incoming });
      // The same message from another of my devices (same client_message_id) is not added twice.
      channel?.emit('.message.sent', { message: { ...mine, body: 'Hello' } });
      channel?.emit('.reaction.changed', { message: 'm2', reactions: [{ emoji: '👍', count: 1, users: [ME] }] });
      channel?.emit('.read', { user: 'u2', message: 'm1' });
    });

    const page = queryClient.getQueryData<MessagePage>(chatKeys.messages('c1'));
    expect(page?.items.map((m) => m.uuid)).toEqual(['m1', 'm2']);
    expect(page?.items[1].status).toBeNull(); // others' messages never carry ticks
    expect(page?.items[1].reactions[0].emoji).toBe('👍');
    expect(page?.items[0].status).toBe('read');
    expect(hook.result.current).toBeNull(); // a new message ends "typing"

    await act(async () => channel?.emit('.message.deleted', { message: 'm2' }));
    expect(queryClient.getQueryData<MessagePage>(chatKeys.messages('c1'))?.items[1].deleted).toBe(true);
    await hook.unmount();
    expect(realtime.channels.has('conversation.c1')).toBe(false);
  });

  it('updates the inbox badge and drops a conversation the person was removed from', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(chatKeys.inbox('all', '', 1), inbox([conversation({ uuid: 'c1' }), conversation({ uuid: 'c2' })]));
    applyInboxEvent(queryClient, { conversation: 'c1', unread_count: 4 });
    applyInboxEvent(queryClient, { conversation: 'c2', removed: true });
    const page = queryClient.getQueryData<InboxPage>(chatKeys.inbox('all', '', 1));
    expect(page?.items.map((item) => [item.uuid, item.unread_count])).toEqual([['c1', 4]]);
  });

  it('ignores read receipts of the reader themselves', () => {
    const queryClient = new QueryClient();
    const mine = message({ uuid: 'm1', sender: { uuid: ME, name: 'Me', initials: 'ME', role: 'advocate', presence: null }, status: 'sent' });
    queryClient.setQueryData<MessagePage>(chatKeys.messages('c1'), { items: [mine], has_more: false, receipts: null });
    applyConversationEvent(queryClient, 'c1', 'read', { user: ME, message: 'm1' }, { me: ME, direct: true });
    expect(queryClient.getQueryData<MessagePage>(chatKeys.messages('c1'))?.items[0].status).toBe('sent');
  });
});

// ── Community ────────────────────────────────────────────────────────────

describe('community post form', () => {
  it('requires the no-client-details confirmation and shows the server’s confidentiality refusal', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/community')
        return ok({
          categories: [{ uuid: 'cat-1', slug: 'civil', name: 'Civil law', position: 1 }],
          guidelines: { text: 'No client names, phone numbers or CNR numbers.', version: 1 },
          limits: { max_title: 150, max_body: 5000, max_comment: 2000, max_files: 4 },
          me: null,
        });
      if (method === 'POST' && path === '/community/posts')
        return {
          status: 422,
          body: { success: false, message: 'Remove the CNR number before you post.', code: 'community_confidential', meta: { found: 'cnr' } },
        };
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/chat/community/new' });

    expect(await screen.findByText('No client names, phone numbers or CNR numbers.')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Civil law'));
    await fireEvent.changeText(screen.getByTestId('post-title'), 'Adjournment practice');
    await fireEvent.changeText(screen.getByTestId('post-body'), 'Case MHAU010012342019 was adjourned again today.');

    // Publishing stays disabled until the author confirms no client or case is identified.
    const publish = screen.getByTestId('publish-post');
    expect(publish).toBeDisabled();
    await fireEvent.press(publish);
    expect(mock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST')).toHaveLength(0);

    await fireEvent(screen.getByTestId('no-client-details'), 'valueChange', true);
    expect(screen.getByTestId('publish-post')).not.toBeDisabled();
    await fireEvent.press(screen.getByTestId('publish-post'));

    const notice = await screen.findByTestId('community-confidential');
    expect(within(notice).getByText('Remove the CNR number before you post.')).toBeTruthy();
    expect(within(notice).getByText('Possible client or case details')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/chat/community/new');
  });
});
