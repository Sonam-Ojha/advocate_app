/**
 * Streamed Legal AI answers (Phase 10, docs/LEGAL_AI.md "Streaming"). The POST
 * endpoints answer as server-sent events when asked with
 * `Accept: text/event-stream`: `start`, `sources`, `delta`… and `done` (or
 * `error`). Refusals (validation, limits, consent, local AI unavailable, no
 * document text) still come back as JSON envelopes with their HTTP status and
 * are thrown as ApiError, like every other request.
 *
 * `expo/fetch` streams response bodies on iOS and Android; on the web it is the
 * browser's fetch. When the request cannot be started at all the caller falls
 * back to the plain JSON request (AiStreamUnavailable).
 */
import { fetch as streamingFetch } from 'expo/fetch';

import { env } from '@/config/env';
import { apiUrl, authHeaders, envelopeError } from '@/lib/api/client';
import { getSelectedPractice } from '@/lib/api/practiceSelection';
import i18n from '@/lib/i18n';

import type { AiConversation, AiMessage, AiStreamEvent, AiTurn } from './types';

export interface SseMessage {
  event: string;
  data: string;
}

/** One event block ("event: x\ndata: {…}"); comments and unknown fields are ignored. */
function parseBlock(block: string): SseMessage | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split('\n')) {
    if (line === '' || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  return data.length > 0 ? { event, data: data.join('\n') } : null;
}

/**
 * Incremental server-sent-events parser: feed it text as it arrives (chunks
 * may split lines, events or CRLF pairs anywhere) and it returns the complete events.
 */
export class SseParser {
  private buffer = '';

  push(chunk: string): SseMessage[] {
    let text = this.buffer + chunk;
    // A "\r" at the very end may be the first half of "\r\n": keep it for the next chunk.
    const trailingCr = text.endsWith('\r');
    if (trailingCr) text = text.slice(0, -1);
    text = text.replace(/\r\n?/g, '\n');
    const messages: SseMessage[] = [];
    let end = text.indexOf('\n\n');
    while (end !== -1) {
      const message = parseBlock(text.slice(0, end));
      if (message) messages.push(message);
      text = text.slice(end + 2);
      end = text.indexOf('\n\n');
    }
    this.buffer = trailingCr ? `${text}\r` : text;
    return messages;
  }

  /** The last event when the stream ended without a blank line. */
  flush(): SseMessage[] {
    const rest = this.buffer.replace(/\r\n?/g, '\n');
    this.buffer = '';
    const message = parseBlock(rest);
    return message ? [message] : [];
  }
}

const EVENTS = ['start', 'sources', 'delta', 'done', 'error'] as const;

/** Typed Legal AI event, or null for unknown events and broken JSON. */
export function toStreamEvent(message: SseMessage): AiStreamEvent | null {
  if (!(EVENTS as readonly string[]).includes(message.event)) return null;
  try {
    const data: unknown = JSON.parse(message.data);
    if (!data || typeof data !== 'object') return null;
    return { event: message.event, data } as AiStreamEvent;
  } catch {
    return null;
  }
}

/** Minimal streaming UTF-8 decoder for runtimes without TextDecoder. */
class Utf8Decoder {
  private pending: number[] = [];

  decode(bytes: Uint8Array, stream: boolean): string {
    const all = this.pending.concat(Array.from(bytes));
    let out = '';
    let i = 0;
    while (i < all.length) {
      const byte = all[i];
      const length = byte < 0x80 ? 1 : byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1;
      if (i + length > all.length) break;
      let code = length === 1 ? byte : byte & (0xff >> (length + 1));
      for (let k = 1; k < length; k += 1) code = (code << 6) | (all[i + k] & 0x3f);
      out += String.fromCodePoint(code);
      i += length;
    }
    this.pending = stream ? all.slice(i) : [];
    return out;
  }
}

function textDecoder(): { decode: (bytes?: Uint8Array, options?: { stream: boolean }) => string } {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8');
  const fallback = new Utf8Decoder();
  return { decode: (bytes, options) => fallback.decode(bytes ?? new Uint8Array(), Boolean(options?.stream)) };
}

/** The streaming request could not be started (no stream support): use the JSON request instead. */
export class AiStreamUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiStreamUnavailable';
  }
}

/**
 * The turn ended without `done`: the user stopped it, the connection broke or
 * the server sent `error`. The server keeps whatever it stored, so the caller
 * reloads the conversation (`conversation` is known once `start` arrived).
 */
export class AiStreamInterrupted extends Error {
  readonly reason: 'stopped' | 'failed';
  readonly conversation: string | null;
  readonly errorCode: string | null;

  constructor(reason: 'stopped' | 'failed', conversation: string | null, errorCode: string | null) {
    super(reason === 'stopped' ? 'Stopped' : 'Stream interrupted');
    this.name = 'AiStreamInterrupted';
    this.reason = reason;
    this.conversation = conversation;
    this.errorCode = errorCode;
  }
}

type Reader = { read: () => Promise<{ done: boolean; value?: Uint8Array | string }> };

/**
 * POSTs a turn and reads the answer as it is written. `onEvent` receives every
 * event; the result is the stored turn ([user, assistant]) from `start` and `done`.
 */
export async function streamAiTurn(
  path: string,
  body: Record<string, unknown>,
  { signal, onEvent }: { signal?: AbortSignal; onEvent?: (event: AiStreamEvent) => void } = {},
): Promise<AiTurn> {
  const practice = getSelectedPractice();
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
    'Accept-Language': i18n.language || env.defaultLocale,
    ...authHeaders(),
  };

  let response: Awaited<ReturnType<typeof streamingFetch>>;
  try {
    response = await streamingFetch(apiUrl(path), { method: 'POST', headers, body: JSON.stringify(body), signal });
  } catch (cause) {
    if (signal?.aborted) throw new AiStreamInterrupted('stopped', null, null);
    throw new AiStreamUnavailable(cause instanceof Error ? cause.message : 'Streaming unavailable');
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream')) {
    // Refused before the stream (JSON envelope), or a server that answered with JSON.
    const json = (await response.json().catch(() => null)) as { success?: boolean; data?: AiTurn } | null;
    if (response.ok && json?.success === true && json.data) return json.data;
    throw envelopeError(json, response.status, practice);
  }

  let conversation: AiConversation | null = null;
  let question: AiMessage | null = null;
  let done: { conversation: AiConversation; message: AiMessage } | null = null;
  let errorCode: string | null = null;
  const parser = new SseParser();
  const handle = (messages: SseMessage[]) => {
    for (const message of messages) {
      const event = toStreamEvent(message);
      if (!event) continue;
      if (event.event === 'start') {
        conversation = event.data.conversation;
        question = event.data.user_message;
      } else if (event.event === 'done') {
        done = event.data;
      } else if (event.event === 'error') {
        errorCode = event.data.error_code ?? 'provider_error';
      }
      onEvent?.(event);
    }
  };

  try {
    const stream = response.body as unknown as { getReader?: () => Reader } | null;
    const reader = stream && typeof stream.getReader === 'function' ? stream.getReader() : null;
    if (reader) {
      const decoder = textDecoder();
      for (;;) {
        const { done: finished, value } = await reader.read();
        if (finished) break;
        if (value !== undefined) handle(parser.push(typeof value === 'string' ? value : decoder.decode(value, { stream: true })));
      }
      handle(parser.push(decoder.decode()));
    } else {
      // No readable body (some web builds): the events arrive at once when the answer is complete.
      handle(parser.push(await response.text()));
    }
    handle(parser.flush());
  } catch {
    const uuid = (conversation as AiConversation | null)?.uuid ?? null;
    throw new AiStreamInterrupted(signal?.aborted ? 'stopped' : 'failed', uuid, signal?.aborted ? null : 'connection_failed');
  }

  const finished = done as { conversation: AiConversation; message: AiMessage } | null;
  if (finished) {
    const user = question as AiMessage | null;
    return { conversation: finished.conversation, messages: user ? [user, finished.message] : [finished.message] };
  }
  const uuid = (conversation as AiConversation | null)?.uuid ?? null;
  throw new AiStreamInterrupted(signal?.aborted ? 'stopped' : 'failed', uuid, errorCode ?? (signal?.aborted ? null : 'connection_failed'));
}
