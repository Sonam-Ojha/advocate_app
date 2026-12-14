/**
 * Real-time connection for the chat (Phase 14, docs/MESSAGING_AND_COMMUNITY.md §3).
 *
 * Self-hosted Laravel Reverb through `laravel-echo` + `pusher-js`. Private channels are
 * authorised by `POST /api/v1/broadcasting/auth` with the bearer token (`authHeaders()`).
 * The database stays the source of truth: when the connection comes back, screens fetch
 * what they missed (`messages?after=`). Without an app key real-time is off and the open
 * conversation is refreshed every 20 s while the app is active instead.
 *
 * The Echo modules are loaded only when a connection is made, so tests (and builds without
 * a key) never load them; tests inject a fake client with `setRealtimeFactory()`.
 */
import { useSyncExternalStore } from 'react';

import { env } from '@/config/env';
import { authHeaders } from '@/lib/api/client';

export type RealtimeStatus = 'off' | 'connecting' | 'connected' | 'disconnected';

export interface RealtimeChannel {
  listen(event: string, callback: (payload: unknown) => void): RealtimeChannel;
  stopListening(event: string, callback?: (payload: unknown) => void): RealtimeChannel;
}

/** The part of Laravel Echo the app uses (a fake in tests). */
export interface RealtimeClient {
  private(name: string): RealtimeChannel;
  leave(name: string): void;
  disconnect(): void;
  socketId(): string | undefined;
  /** Calls back with the connection state ('connecting', 'connected', 'unavailable', 'disconnected', …). */
  onStateChange(callback: (state: string) => void): void;
}

export interface RealtimeSettings {
  key: string;
  host: string;
  port: number;
  tls: boolean;
  authEndpoint: string;
}

type Factory = (settings: RealtimeSettings) => RealtimeClient;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function hostOf(url: string): { host: string; https: boolean } | null {
  const match = /^(https?):\/\/(\[[^\]]+\]|[^/:]+)/i.exec(url);
  return match ? { host: match[2], https: match[1].toLowerCase() === 'https' } : null;
}

/**
 * Connection settings from the environment, or null when real-time is off (no key).
 * A `localhost` Reverb host is replaced by the API's host when the API is reached elsewhere
 * (Android emulator `10.0.2.2`, a LAN address on a physical device): both run on the same server.
 */
export function realtimeSettings(source: typeof env = env): RealtimeSettings | null {
  if (!source.reverbKey) return null;
  const api = hostOf(source.apiBaseUrl);
  let host = source.reverbHost || api?.host || 'localhost';
  if (LOCAL_HOSTS.has(host) && api && !LOCAL_HOSTS.has(api.host)) host = api.host;
  const scheme = source.reverbScheme || (api?.https ? 'https' : 'http');
  const tls = scheme === 'https';
  const port = Number(source.reverbPort) || (tls ? 443 : 80);
  return { key: source.reverbKey, host, port, tls, authEndpoint: `${source.apiBaseUrl}/api/${source.apiVersion}/broadcasting/auth` };
}

/** Asks the API whether this person may listen on a private channel. */
async function authorize(endpoint: string, socketId: string, channelName: string): Promise<{ auth: string; channel_data?: string }> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ socket_id: socketId, channel_name: channelName }),
  });
  const json = (await response.json().catch(() => null)) as { auth?: string; data?: { auth?: string } } | null;
  const auth = json?.auth ?? json?.data?.auth;
  if (!response.ok || !auth) throw new Error(`broadcasting_auth_${response.status}`);
  return { auth };
}

/** The real client: Laravel Echo with the Reverb broadcaster. */
const echoFactory: Factory = (settings) => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const pusherModule = require('pusher-js');
  const Pusher = pusherModule.default ?? pusherModule;
  const Echo = require('laravel-echo').default;
  /* eslint-enable @typescript-eslint/no-require-imports */
  const echo = new Echo({
    broadcaster: 'reverb',
    Pusher,
    key: settings.key,
    wsHost: settings.host,
    wsPort: settings.port,
    wssPort: settings.port,
    forceTLS: settings.tls,
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel: { name: string }) => ({
      authorize: (socketId: string, callback: (error: Error | null, data: { auth: string } | null) => void) => {
        authorize(settings.authEndpoint, socketId, channel.name)
          .then((data) => callback(null, data))
          .catch((error: Error) => callback(error, null));
      },
    }),
  });
  return {
    private: (name) => echo.private(name),
    leave: (name) => echo.leave(name),
    disconnect: () => echo.disconnect(),
    socketId: () => echo.socketId(),
    onStateChange: (callback) =>
      echo.connector.pusher.connection.bind('state_change', (states: { current: string }) => callback(states.current)),
  };
};

let factory: Factory = echoFactory;
let client: RealtimeClient | null = null;
let state: { status: RealtimeStatus; reconnects: number } = { status: 'off', reconnects: 0 };
let everConnected = false;
const listeners = new Set<() => void>();
const reconnectListeners = new Set<() => void>();
/** How many screens listen on each channel (left only when the last one stops). */
const channelUsers = new Map<string, number>();

function emit(next: Partial<typeof state>): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

/** Tests: replace the Echo client (null restores the real one). */
export function setRealtimeFactory(next: Factory | null): void {
  factory = next ?? echoFactory;
}

/** Opens the connection for the signed-in person (no-op without a key or when already open). */
export function connectRealtime(settings: RealtimeSettings | null = realtimeSettings()): RealtimeClient | null {
  if (client) return client;
  if (!settings) return null;
  try {
    client = factory(settings);
  } catch {
    client = null;
    emit({ status: 'off' });
    return null;
  }
  everConnected = false;
  emit({ status: 'connecting' });
  client.onStateChange((current) => {
    if (current === 'connected') {
      const again = everConnected;
      everConnected = true;
      emit({ status: 'connected', reconnects: again ? state.reconnects + 1 : state.reconnects });
      // Catch up on what happened while the connection was down.
      if (again) for (const listener of reconnectListeners) listener();
    } else if (current === 'connecting') {
      emit({ status: 'connecting' });
    } else {
      emit({ status: 'disconnected' });
    }
  });
  return client;
}

/** Closes the connection (sign-out). */
export function disconnectRealtime(): void {
  const current = client;
  client = null;
  everConnected = false;
  channelUsers.clear();
  if (current) {
    try {
      current.disconnect();
    } catch {
      // Already closed.
    }
  }
  emit({ status: 'off', reconnects: 0 });
}

export function getRealtimeClient(): RealtimeClient | null {
  return client;
}

/** Socket id of this connection, sent as `X-Socket-ID` so the API skips echoing our own events back. */
export function realtimeSocketId(): string | undefined {
  try {
    return client?.socketId();
  } catch {
    return undefined;
  }
}

/** Listens on a private channel; returns the function that stops listening (and leaves the channel). */
export function subscribePrivate(channel: string, handlers: Record<string, (payload: unknown) => void>): () => void {
  const current = client;
  if (!current) return () => undefined;
  const subscription = current.private(channel);
  channelUsers.set(channel, (channelUsers.get(channel) ?? 0) + 1);
  for (const [event, handler] of Object.entries(handlers)) subscription.listen(`.${event}`, handler);
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    for (const [event, handler] of Object.entries(handlers)) subscription.stopListening(`.${event}`, handler);
    const left = (channelUsers.get(channel) ?? 1) - 1;
    if (left > 0) {
      channelUsers.set(channel, left);
      return;
    }
    channelUsers.delete(channel);
    if (client !== current) return;
    try {
      current.leave(channel);
    } catch {
      // Connection already closed.
    }
  };
}

/** Called after the connection came back (not on the first connect). */
export function onRealtimeReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener);
  return () => reconnectListeners.delete(listener);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => state;

export function useRealtimeState(): { status: RealtimeStatus; reconnects: number } {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
