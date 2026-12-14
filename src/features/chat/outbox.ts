/**
 * Offline queue for messages (Phase 14, D9). A message gets one `client_message_id` when it is
 * written and keeps it for every attempt, so the server stores it once however often it is sent.
 * The queue lives in memory only (confidential text never goes to unencrypted device storage);
 * closing the app drops unsent messages. Messages that failed for lack of a connection are sent
 * again when the connection comes back; the person can also press "Retry" (same id).
 */
import type { QueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import type { PickedFile } from '@/features/documents/types';
import { ApiError } from '@/lib/api/client';
import { uuidV4 } from '@/lib/uuid';

import { messageForm, postMessage, storeMessage, chatKeys } from './queries';
import type { PendingMessage, ReplyRef } from './types';

let queue: PendingMessage[] = [];
const listeners = new Set<() => void>();
const snapshots = new Map<string, PendingMessage[]>();
let client: QueryClient | null = null;

function emit(next: PendingMessage[]): void {
  queue = next;
  snapshots.clear();
  for (const listener of listeners) listener();
}

function update(id: string, patch: Partial<PendingMessage>): void {
  emit(queue.map((item) => (item.client_message_id === id ? { ...item, ...patch } : item)));
}

/** Messages of one conversation that are not stored on the server yet. */
export function pendingFor(conversation: string): PendingMessage[] {
  let list = snapshots.get(conversation);
  if (!list) {
    list = queue.filter((item) => item.conversation === conversation);
    snapshots.set(conversation, list);
  }
  return list;
}

/** Everything in the queue (tests and diagnostics). */
export function allPending(): PendingMessage[] {
  return queue;
}

/** The query client the queue writes sent messages into (set by the chat screens). */
export function attachOutbox(queryClient: QueryClient): void {
  client = queryClient;
}

function isNetworkFailure(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.code === 'network_error');
}

/** Sends one queued message with its own `client_message_id` (the same on every attempt). */
export async function sendPending(id: string): Promise<void> {
  const item = queue.find((entry) => entry.client_message_id === id);
  if (!item || item.state === 'sending') return;
  update(id, { state: 'sending', error: null });
  try {
    const message = await postMessage(
      item.conversation,
      messageForm({ body: item.body, client_message_id: item.client_message_id, reply_to: item.reply_to?.uuid ?? null, files: item.files, voice: item.voice }),
    );
    emit(queue.filter((entry) => entry.client_message_id !== id));
    if (client) {
      storeMessage(client, item.conversation, message);
      void client.invalidateQueries({ queryKey: chatKeys.inboxAll });
    }
  } catch (error) {
    // 409 duplicate_client_message_id: this id belongs to another message of ours; never resend it blindly.
    update(id, {
      state: 'failed',
      error: isNetworkFailure(error) ? 'network' : error instanceof Error && error.message ? error.message : 'failed',
    });
  }
}

/** Adds a message to the queue and sends it right away. */
export function enqueueMessage(input: {
  conversation: string;
  body: string;
  reply_to?: ReplyRef | null;
  files?: PickedFile[];
  voice?: { duration: number } | null;
}): PendingMessage {
  const item: PendingMessage = {
    client_message_id: uuidV4(),
    conversation: input.conversation,
    body: input.body,
    reply_to: input.reply_to ?? null,
    files: input.files ?? [],
    voice: input.voice ?? null,
    state: 'queued',
    error: null,
    created_at: new Date().toISOString(),
  };
  emit([...queue, item]);
  void sendPending(item.client_message_id);
  return item;
}

/** "Retry": the same message, the same id. */
export function retryPending(id: string): Promise<void> {
  return sendPending(id);
}

export function discardPending(id: string): void {
  emit(queue.filter((entry) => entry.client_message_id !== id));
}

/** The connection is back: send again what failed for lack of it. */
export function flushNetworkFailures(): void {
  for (const item of queue) if (item.state === 'failed' && item.error === 'network') void sendPending(item.client_message_id);
}

/** Sign-out: the queue belongs to the person who wrote it. */
export function clearOutbox(): void {
  emit([]);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePendingMessages(conversation: string): PendingMessage[] {
  const snapshot = useCallback(() => pendingFor(conversation), [conversation]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
