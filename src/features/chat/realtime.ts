/**
 * Real-time chat events merged into the TanStack cache (Phase 14, D1).
 *
 * - `private-user.{uuid}`: `inbox.updated` (unread count, conversation removed) and
 *   `group.invitation` → the inbox, the badge and the invitation list.
 * - `private-conversation.{uuid}`: new / edited / deleted messages, reactions, read and
 *   delivered ticks, typing.
 *
 * After a reconnect the open conversations fetch what they missed (`messages?after=`).
 */
import NetInfo from '@react-native-community/netinfo';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { connectRealtime, disconnectRealtime, onRealtimeReconnect, subscribePrivate, useRealtimeState } from '@/lib/realtime';

import { markUpTo, patchInbox, withDeleted, withReactions } from './merge';
import { attachOutbox, flushNetworkFailures } from './outbox';
import { chatKeys, storeMessage } from './queries';
import type { InboxPage, Message, MessagePage, Reaction } from './types';

type Payload = Record<string, unknown>;

const asPayload = (value: unknown): Payload => (value && typeof value === 'object' ? (value as Payload) : {});

/** Applies an `inbox.updated` event: the badge of one conversation, or its removal. */
export function applyInboxEvent(queryClient: QueryClient, event: Payload): void {
  const conversation = typeof event.conversation === 'string' ? event.conversation : null;
  if (!conversation) return;
  if (event.removed === true) {
    queryClient.setQueriesData<InboxPage>({ queryKey: chatKeys.inboxAll }, (page) =>
      page ? { ...page, items: page.items.filter((item) => item.uuid !== conversation) } : page,
    );
    queryClient.removeQueries({ queryKey: chatKeys.conversation(conversation) });
  } else if (typeof event.unread_count === 'number') {
    const unread = event.unread_count;
    queryClient.setQueriesData<InboxPage>({ queryKey: chatKeys.inboxAll }, (page) => patchInbox(page, conversation, { unread_count: unread }));
  }
  // The new last message, order and totals come from the server.
  void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll });
  void queryClient.invalidateQueries({ queryKey: chatKeys.unread });
}

/** Applies a conversation event to the cached messages; returns the typing person's name, if any. */
export function applyConversationEvent(
  queryClient: QueryClient,
  conversation: string,
  event: string,
  payload: Payload,
  options: { me: string | null; direct: boolean },
): { typing?: { user: string; name: string } } {
  const key = chatKeys.messages(conversation);
  switch (event) {
    case 'message.sent':
    case 'message.updated': {
      const message = payload.message as Message | undefined;
      if (message && typeof message === 'object' && typeof message.uuid === 'string') {
        // The sender's own copy keeps its ticks; others never get a status.
        const own = options.me !== null && message.sender?.uuid === options.me;
        storeMessage(queryClient, conversation, { ...message, status: own ? (message.status ?? 'sent') : null });
      }
      if (event === 'message.sent') void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll });
      return {};
    }
    case 'message.deleted': {
      if (typeof payload.message === 'string') {
        const uuid = payload.message;
        queryClient.setQueryData<MessagePage | undefined>(key, (page) => withDeleted(page, uuid));
      }
      return {};
    }
    case 'reaction.changed': {
      if (typeof payload.message === 'string' && Array.isArray(payload.reactions)) {
        const uuid = payload.message;
        const reactions = payload.reactions as Reaction[];
        queryClient.setQueryData<MessagePage | undefined>(key, (page) => withReactions(page, uuid, reactions));
      }
      return {};
    }
    case 'read':
    case 'delivered': {
      if (payload.user === options.me || typeof payload.message !== 'string') return {};
      if (options.direct) {
        const uuid = payload.message;
        queryClient.setQueryData<MessagePage | undefined>(key, (page) => (page ? markUpTo(page, uuid, event) : page));
      } else {
        // Several readers: the server computes the ticks.
        void queryClient.invalidateQueries({ queryKey: key });
      }
      return {};
    }
    case 'typing': {
      if (typeof payload.user === 'string' && payload.user !== options.me) {
        return { typing: { user: payload.user, name: typeof payload.name === 'string' ? payload.name : '' } };
      }
      return {};
    }
    default:
      return {};
  }
}

/**
 * Signed-in chat session (mounted once in the role tabs): opens the real-time connection,
 * follows the person's inbox channel, re-sends queued messages when the connection returns
 * and closes everything on sign-out.
 */
export function useChatSession(user: { uuid: string } | null, enabled: boolean) {
  const queryClient = useQueryClient();
  const live = useRealtimeState().status !== 'off';
  const uuid = user?.uuid ?? null;

  useEffect(() => {
    attachOutbox(queryClient);
  }, [queryClient]);

  useEffect(() => {
    if (!uuid || !enabled) return;
    connectRealtime();
    return () => disconnectRealtime();
  }, [uuid, enabled]);

  useEffect(() => {
    if (!uuid || !enabled || !live) return;
    return subscribePrivate(`user.${uuid}`, {
      'inbox.updated': (payload) => applyInboxEvent(queryClient, asPayload(payload)),
      'group.invitation': () => {
        void queryClient.invalidateQueries({ queryKey: chatKeys.invitations });
      },
    });
    // Subscribed again only when the connection is opened again (not on every state change).
  }, [uuid, enabled, live, queryClient]);

  useEffect(() => {
    if (!uuid || !enabled) return;
    const stopReconnect = onRealtimeReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'messages'] });
      void queryClient.invalidateQueries({ queryKey: chatKeys.inboxAll });
      void queryClient.invalidateQueries({ queryKey: chatKeys.unread });
      flushNetworkFailures();
    });
    let wasOffline = false;
    const stopNet = NetInfo.addEventListener((net) => {
      const online = net.isConnected !== false && net.isInternetReachable !== false;
      if (online && wasOffline) flushNetworkFailures();
      wasOffline = !online;
    });
    return () => {
      stopReconnect();
      stopNet();
    };
  }, [uuid, enabled, queryClient]);
}

/** Events of one open conversation; returns who is typing right now. */
export function useConversationEvents(conversation: string, me: string | null, direct: boolean): string | null {
  const queryClient = useQueryClient();
  const live = useRealtimeState().status !== 'off';
  const [typing, setTyping] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!conversation || !live) return;
    const handle = (event: string) => (payload: unknown) => {
      const result = applyConversationEvent(queryClient, conversation, event, asPayload(payload), { me, direct });
      if (result.typing) {
        setTyping(result.typing.name);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setTyping(null), 6000);
      } else if (event === 'message.sent') {
        setTyping(null);
      }
    };
    const events = ['message.sent', 'message.updated', 'message.deleted', 'reaction.changed', 'read', 'delivered', 'typing'];
    const stop = subscribePrivate(`conversation.${conversation}`, Object.fromEntries(events.map((event) => [event, handle(event)])));
    return () => {
      stop();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [conversation, me, direct, live, queryClient]);

  return typing;
}
