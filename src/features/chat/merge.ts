/**
 * Pure helpers that merge server pages and real-time events into the cached message list
 * (Phase 14). The database is the source of truth: an event never invents a message, it only
 * adds or replaces what the server sent.
 */
import type { Conversation, InboxPage, Message, MessagePage, MessageStatus, Reaction } from './types';

const STATUS_RANK: Record<MessageStatus, number> = { sent: 0, delivered: 1, read: 2 };

function time(message: Message): number {
  const value = message.created_at ? Date.parse(message.created_at) : NaN;
  return Number.isNaN(value) ? Number.MAX_SAFE_INTEGER : value;
}

/**
 * Adds new messages in time order and replaces known ones (same uuid; or the sender's own
 * message with the same `client_message_id`). Keeps the better tick of the two copies.
 */
export function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  const result = existing.slice();
  for (const message of incoming) {
    const index = result.findIndex(
      (item) => item.uuid === message.uuid || (message.client_message_id !== null && item.client_message_id === message.client_message_id),
    );
    if (index >= 0) {
      const previous = result[index];
      const status = bestStatus(previous.status, message.status);
      result[index] = { ...message, client_message_id: message.client_message_id ?? previous.client_message_id, status };
      continue;
    }
    const at = time(message);
    let position = result.length;
    while (position > 0 && time(result[position - 1]) > at) position -= 1;
    result.splice(position, 0, message);
  }
  return result;
}

function bestStatus(a: MessageStatus | null, b: MessageStatus | null): MessageStatus | null {
  if (a === null) return b;
  if (b === null) return a;
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

/** Raises the ticks of the reader's own messages up to the given read / delivered message. */
export function applyReceipts(items: Message[], receipts: MessagePage['receipts']): Message[] {
  if (!receipts) return items;
  const readIndex = receipts.read ? items.findIndex((m) => m.uuid === receipts.read) : -1;
  const deliveredIndex = receipts.delivered ? items.findIndex((m) => m.uuid === receipts.delivered) : -1;
  if (readIndex < 0 && deliveredIndex < 0) return items;
  return items.map((message, index) => {
    if (message.status === null) return message;
    const reached: MessageStatus | null = index <= readIndex ? 'read' : index <= deliveredIndex ? 'delivered' : null;
    const status = bestStatus(message.status, reached);
    return status === message.status ? message : { ...message, status };
  });
}

/** A `read` / `delivered` event from the other person: ticks up to that message. */
export function markUpTo(page: MessagePage, uuid: string, status: 'read' | 'delivered'): MessagePage {
  const receipts = { read: page.receipts?.read ?? null, delivered: page.receipts?.delivered ?? null };
  if (status === 'read') receipts.read = uuid;
  else receipts.delivered = uuid;
  return { ...page, receipts, items: applyReceipts(page.items, receipts) };
}

export function withMessage(page: MessagePage | undefined, message: Message): MessagePage {
  if (!page) return { items: [message], has_more: false, receipts: null };
  return { ...page, items: mergeMessages(page.items, [message]) };
}

/** `message.deleted`: the server keeps a "deleted" placeholder; show it the same way without a refetch. */
export function withDeleted(page: MessagePage | undefined, uuid: string): MessagePage | undefined {
  if (!page) return page;
  return {
    ...page,
    items: page.items.map((m) => (m.uuid === uuid ? { ...m, deleted: true, body: null, attachments: [], reactions: [], pinned: false } : m)),
  };
}

export function withReactions(page: MessagePage | undefined, uuid: string, reactions: Reaction[]): MessagePage | undefined {
  if (!page) return page;
  return { ...page, items: page.items.map((m) => (m.uuid === uuid ? { ...m, reactions } : m)) };
}

/** Puts a server copy of a conversation into an inbox page (unread counts, last message). */
export function patchInbox(page: InboxPage | undefined, uuid: string, patch: Partial<Conversation>): InboxPage | undefined {
  if (!page) return page;
  let found = false;
  const items = page.items.map((item) => {
    if (item.uuid !== uuid) return item;
    found = true;
    return { ...item, ...patch };
  });
  return found ? { ...page, items } : page;
}
