/**
 * Phase 10 (Advanced Legal AI, docs/LEGAL_AI.md): streamed answers, conversation
 * kinds and prepared tasks, checked citations, the library viewer and the entry
 * points on the case and document screens.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Linking, Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import CasesLayout from '@/app/advocate/cases/_layout';
import CaseDetail from '@/app/advocate/cases/[uuid]/index';
import DocumentsLayout from '@/app/advocate/documents/_layout';
import DocumentDetail from '@/app/advocate/documents/[uuid]';
import AiConversationRoute from '@/app/advocate/ai/[uuid]';
import AiHistory from '@/app/advocate/ai/history';
import AiHome from '@/app/advocate/ai/index';
import AiLayout from '@/app/advocate/ai/_layout';
import AiLibraryRoute from '@/app/advocate/ai/library/[uuid]';
import NewAiConversation from '@/app/advocate/ai/new';
import SettingsLayout from '@/app/advocate/settings/_layout';
import SettingsIndex from '@/app/advocate/settings/index';
import { actionLabel, aiRequestError } from '@/features/ai/format';
import { turnBody } from '@/features/ai/queries';
import { SseParser, toStreamEvent } from '@/features/ai/streaming';
import type { AiConversation, AiLibraryDetail, AiMessage, AiStatus } from '@/features/ai/types';
import type { AuthUser } from '@/features/auth/types';
import type { DocumentItem } from '@/features/documents/types';
import type { LegalCase } from '@/features/practice/types';
import { ApiError } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import { makeUser, rootLayoutFor } from '@/test/utils';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
const expoFetch = (jest.requireMock('expo/fetch') as { fetch: jest.Mock }).fetch;

// ── API stub (JSON requests through global fetch) ─────────────────────────

interface ApiRequest {
  method: string;
  path: string;
  search: URLSearchParams;
  body: Record<string, unknown> | undefined;
}
type Result = { status?: number; body: unknown } | undefined;
type Handler = (request: ApiRequest) => Result;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const page = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 } });

function mockApi(handler: Handler = () => undefined): jest.Mock {
  const mock = jest.fn((input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const request = { method, path, search: url.searchParams, body };
    const result = handler(request) ?? world(request);
    if (!result) return Promise.reject(new Error(`Unmocked request: ${method} ${path}`));
    const status = result.status ?? 200;
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response);
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const lastBody = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(calls(mock, method, path).at(-1)!.init?.body));

// ── Streamed responses (expo/fetch) ───────────────────────────────────────

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** A response body whose chunks the test pushes; reading fails once the request is aborted. */
function controlledStream(signal?: AbortSignal | null) {
  const queue: Uint8Array[] = [];
  let closed = false;
  let waiting: { resolve: (r: { done: boolean; value?: Uint8Array }) => void; reject: (e: Error) => void } | null = null;
  signal?.addEventListener('abort', () => {
    waiting?.reject(new Error('aborted'));
    waiting = null;
  });
  const deliver = (value: Uint8Array) => {
    if (waiting) {
      waiting.resolve({ done: false, value });
      waiting = null;
    } else queue.push(value);
  };
  return {
    push: (text: string) => deliver(new TextEncoder().encode(text)),
    pushBytes: (bytes: Uint8Array) => deliver(bytes),
    close: () => {
      closed = true;
      waiting?.resolve({ done: true });
      waiting = null;
    },
    body: {
      getReader: () => ({
        read: () => {
          if (queue.length > 0) return Promise.resolve({ done: false, value: queue.shift() });
          if (closed) return Promise.resolve({ done: true });
          if (signal?.aborted) return Promise.reject(new Error('aborted'));
          return new Promise<{ done: boolean; value?: Uint8Array }>((resolve, reject) => {
            waiting = { resolve, reject };
          });
        },
      }),
    },
  };
}

type Stream = ReturnType<typeof controlledStream>;

/** expo/fetch answers with an event stream the test controls; returns a getter for it. */
function mockStreaming(): { current: () => Stream } {
  let stream: Stream | null = null;
  expoFetch.mockImplementation(async (_url: string, init?: { signal?: AbortSignal }) => {
    stream = controlledStream(init?.signal);
    return { ok: true, status: 200, headers: { get: () => 'text/event-stream; charset=UTF-8' }, body: stream.body };
  });
  return { current: () => stream! };
}

// ── Fixtures ──────────────────────────────────────────────────────────────

function makeStatus(overrides: Partial<AiStatus> = {}): AiStatus {
  return {
    available: true,
    reason: null,
    uses_external_provider: false,
    external_consent_at: null,
    providers: [{ provider: 'ollama', label: 'Ollama', external: false }],
    languages: ['en', 'hi'],
    max_message_length: 8000,
    case_data_shared: false,
    local_available: true,
    case_ai_available: true,
    document_search: 'semantic',
    library: { acts: 1, judgments: 1 },
    actions: { general: ['explain_law'], case: ['case_summary', 'court_questions', 'case_preparation'], document: ['document_summary', 'document_analysis'] },
    streaming: false,
    usage: {
      daily: { requests: 1, request_limit: 50, tokens: 100, token_limit: null, resets_at: '2026-12-09T18:30:00+00:00' },
      monthly: { requests: 1, request_limit: null, tokens: 100, token_limit: null, resets_at: '2026-12-31T18:30:00+00:00' },
    },
    ...overrides,
  };
}

function makeConversation(overrides: Partial<AiConversation> = {}): AiConversation {
  return {
    uuid: 'c-1',
    title: 'Limitation for a money suit',
    language: 'en',
    kind: 'general',
    context: { case: null, document: null },
    message_count: 2,
    last_message_at: '2026-12-09T10:05:00+00:00',
    created_at: '2026-12-09T10:00:00+00:00',
    ...overrides,
  };
}

function makeMessage(overrides: Partial<AiMessage>): AiMessage {
  return {
    uuid: 'm-x',
    role: 'assistant',
    content: null,
    status: 'completed',
    error_code: null,
    provider: 'ollama',
    provider_label: 'Ollama',
    model: 'llama3.1',
    used_fallback: false,
    input_tokens: null,
    output_tokens: null,
    action: null,
    params: null,
    sources: [],
    citations: [],
    verification: { verified: 0, not_verified: 0 },
    partial: false,
    created_at: '2026-12-09T10:05:00+00:00',
    ...overrides,
  };
}

const history = (): AiMessage[] => [
  makeMessage({ uuid: 'm-1', role: 'user', content: 'What is the limitation period for a money suit?', provider: null, provider_label: null }),
  makeMessage({ uuid: 'm-2', content: 'Generally three years.' }),
];

const caseContext = { case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' }, document: null };

function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: null,
    filing_year: 2026,
    category: 'criminal',
    case_type: null,
    court_name: 'District Court',
    court_location: null,
    judge_name: null,
    petitioner: null,
    respondent: null,
    opposing_advocate: null,
    client_side: null,
    status: 'active',
    priority: 'normal',
    filed_on: null,
    next_hearing_date: null,
    description: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    clients: [],
    acts: [],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  };
}

function makeDocument(overrides: Partial<DocumentItem> = {}): DocumentItem {
  return {
    uuid: 'doc-1',
    title: 'FIR copy',
    description: null,
    category: 'other' as DocumentItem['category'],
    access_level: 'case_team',
    archived_at: null,
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026', archived: false },
    folder: null,
    tags: [],
    file: null,
    versions_count: 1,
    text: { status: 'completed', engine: 'tesseract-js', languages: 'eng', confidence: 90, excerpt: 'FIR' },
    shared_with: [],
    uploaded_by: { name: 'Asha Verma' },
    can_change_access: true,
    created_at: '2026-12-08T09:00:00+00:00',
    updated_at: '2026-12-08T09:00:00+00:00',
    ...overrides,
  };
}

function makeLibrary(overrides: Partial<AiLibraryDetail> = {}): AiLibraryDetail {
  return {
    uuid: 'lib-1',
    kind: 'act',
    title: 'Bharatiya Nyaya Sanhita, 2023',
    short_name: 'BNS',
    citations: [],
    court: null,
    decided_on: null,
    year: 2023,
    source_url: 'https://www.indiacode.nic.in/bns',
    sections_count: 2,
    aliases: ['भारतीय न्याय संहिता'],
    summary: null,
    sections: [{ number: '103', heading: 'Punishment for murder', text: 'Whoever commits murder shall be punished…' }],
    ...overrides,
  };
}

let status = makeStatus();

function world({ method, path }: ApiRequest): Result {
  if (method === 'GET' && path === '/ai/status') return ok(status);
  if (method === 'GET' && path === '/ai/conversations') return ok(page([makeConversation()]));
  if (method === 'GET' && path === '/ai/conversations/c-1') return ok({ conversation: makeConversation(), messages: history() });
  if (method === 'GET' && path === '/practices') return ok({ items: [], default: '' });
  if (method === 'GET' && path === '/cases/case-1') return ok({ case: makeCase(), counts: { notes: 0, timeline: 0, documents: 1 } });
  if (method === 'GET' && path === '/cases') return ok(page([makeCase()]));
  if (method === 'GET' && path === '/documents/doc-1') return ok({ document: makeDocument(), versions: [], case_clients: [] });
  if (method === 'GET' && path === '/documents') return ok(page([makeDocument()]));
  if (method === 'GET' && path === '/cases/case-1/document-folders') return ok([]);
  return undefined;
}

// ── Routes ────────────────────────────────────────────────────────────────

function stub(label: string) {
  function Stub() {
    return <Text>{label}</Text>;
  }
  return Stub;
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/welcome': stub('welcome-stub'),
    'advocate/_layout': AdvocateLayout,
    'advocate/index': stub('dashboard-stub'),
    'advocate/hearings': stub('hearings'),
    'advocate/clients': stub('clients'),
    'advocate/cases/_layout': CasesLayout,
    'advocate/cases/index': stub('cases'),
    'advocate/cases/[uuid]/index': CaseDetail,
    'advocate/documents/_layout': DocumentsLayout,
    'advocate/documents/index': stub('documents'),
    'advocate/documents/[uuid]': DocumentDetail,
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': SettingsIndex,
    'advocate/ai/_layout': AiLayout,
    'advocate/ai/index': AiHome,
    'advocate/ai/history': AiHistory,
    'advocate/ai/new': NewAiConversation,
    'advocate/ai/[uuid]': AiConversationRoute,
    'advocate/ai/library/[uuid]': AiLibraryRoute,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access', 'ai.assistant.use'], ...overrides });
const open = (url: string, user: AuthUser = advocate()) => renderRouter(routes(user), { initialUrl: url });

beforeEach(() => {
  status = makeStatus();
  expoFetch.mockReset();
  expoFetch.mockRejectedValue(new TypeError('Streaming is not supported'));
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

// ── Helpers ───────────────────────────────────────────────────────────────

describe('server-sent events parser', () => {
  it('returns complete events from chunks split anywhere, with CRLF, comments and multi-line data', () => {
    const parser = new SseParser();
    expect(parser.push('event: delta\r')).toEqual([]);
    expect(parser.push('\ndata: {"text":"Hel')).toEqual([]);
    expect(parser.push('lo"}\r\n\r\n: keep-alive\n\nevent: sources\ndata: {"sources":')).toEqual([{ event: 'delta', data: '{"text":"Hello"}' }]);
    expect(parser.push('[]}\n\ndata: line one\ndata: line two\n\n')).toEqual([
      { event: 'sources', data: '{"sources":[]}' },
      { event: 'message', data: 'line one\nline two' },
    ]);
    expect(parser.push('event: done\ndata: {"x":1}')).toEqual([]);
    expect(parser.flush()).toEqual([{ event: 'done', data: '{"x":1}' }]);
  });

  it('types known Legal AI events and skips unknown events and broken JSON', () => {
    expect(toStreamEvent({ event: 'delta', data: '{"text":"धारा"}' })).toEqual({ event: 'delta', data: { text: 'धारा' } });
    expect(toStreamEvent({ event: 'error', data: '{"error_code":"provider_error"}' })).toEqual({ event: 'error', data: { error_code: 'provider_error' } });
    expect(toStreamEvent({ event: 'ping', data: '{}' })).toBeNull();
    expect(toStreamEvent({ event: 'delta', data: '{broken' })).toBeNull();
  });
});

describe('Legal AI request helpers', () => {
  it('builds turn bodies for new and existing conversations', () => {
    expect(turnBody({ content: 'Hi', language: 'en', kind: 'general' }, false)).toEqual({ content: 'Hi', language: 'en' });
    expect(turnBody({ action: 'case_summary', language: 'hi', kind: 'case', case: 'case-1', document: 'doc-9' }, false)).toEqual({
      action: 'case_summary',
      language: 'hi',
      kind: 'case',
      case: 'case-1',
    });
    expect(turnBody({ action: 'explain_law', params: { act: 'BNS', section: '103' }, language: 'en', kind: 'case', case: 'case-1' }, true)).toEqual({
      action: 'explain_law',
      params: { act: 'BNS', section: '103' },
    });
  });

  it('labels prepared tasks and translates the Phase 10 refusals', () => {
    const t = i18n.t.bind(i18n);
    expect(actionLabel('explain_law', { act: 'BNS', section: '103' }, t)).toBe('Explain section 103 of BNS');
    expect(actionLabel('court_questions', null, t)).toBe('Questions the court may ask');
    expect(aiRequestError(new ApiError('x', 503, 'ai_local_unavailable'), t, 'en')).toMatch(/need the local AI model/);
    expect(aiRequestError(new ApiError('x', 422, 'ai_document_no_text'), t, 'en')).toMatch(/no readable text yet/);
    expect(aiRequestError(new ApiError('x', 422, 'ai_action_invalid'), t, 'en')).toBe('This task is not available for this conversation.');
  });
});

// ── Streaming ─────────────────────────────────────────────────────────────

describe('streamed answers', () => {
  it('shows the answer while it is written, then the stored answer with its checked references', async () => {
    status = makeStatus({ streaming: true });
    const streaming = mockStreaming();
    mockApi();
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');

    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Can the delay be condoned?');
    await fireEvent.press(screen.getByTestId('ai-send'));
    await waitFor(() => expect(expoFetch).toHaveBeenCalledTimes(1));

    const [url, init] = expoFetch.mock.calls[0] as [string, { method: string; headers: Record<string, string>; body: string }];
    expect(url).toMatch(/\/api\/v1\/ai\/conversations\/c-1\/messages$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Accept).toBe('text/event-stream');
    expect(JSON.parse(init.body)).toEqual({ content: 'Can the delay be condoned?' });

    const question = makeMessage({ uuid: 'm-3', role: 'user', content: 'Can the delay be condoned?', provider: null, provider_label: null });
    await act(async () => {
      streaming.current().push(sse('start', { conversation: makeConversation(), user_message: question }));
      streaming.current().push(sse('sources', { sources: [{ type: 'library', uuid: 'lib-2', title: 'Limitation Act, 1963', label: 'Section 5', excerpt: 'Extension…' }] }));
      // A Hindi word split across two chunks in the middle of a character.
      const bytes = new TextEncoder().encode(sse('delta', { text: 'Under section 5 (धारा 5), ' }));
      const cut = bytes.indexOf(0xe0) + 1;
      streaming.current().pushBytes(bytes.slice(0, cut));
      streaming.current().pushBytes(bytes.slice(cut));
    });

    const live = await screen.findByTestId('ai-streaming');
    expect(within(live).getByText(/Under section 5 \(धारा 5\),/)).toBeTruthy();
    expect(within(screen.getByTestId('ai-pending-question')).getByText('Can the delay be condoned?')).toBeTruthy();
    expect(screen.getByTestId('ai-stop')).toBeTruthy();
    expect(screen.queryByTestId('ai-send')).toBeNull();

    const answer = makeMessage({
      uuid: 'm-4',
      content: 'Under section 5 (धारा 5), only for appeals and applications.',
      citations: [{ text: 'section 5 of the Limitation Act', kind: 'statute', status: 'verified', act: 'Limitation Act', section: '5', source: { type: 'library', uuid: 'lib-2', title: 'Limitation Act, 1963', section: '5' } }],
      verification: { verified: 1, not_verified: 0 },
    });
    await act(async () => {
      streaming.current().push(sse('delta', { text: 'only for appeals and applications.' }));
      streaming.current().push(sse('done', { conversation: makeConversation({ message_count: 4 }), message: answer }));
      streaming.current().close();
    });

    const stored = within(await screen.findByTestId('ai-message-m-4'));
    expect(stored.getByText('Under section 5 (धारा 5), only for appeals and applications.')).toBeTruthy();
    expect(stored.getByText('Verified')).toBeTruthy();
    expect(within(screen.getByTestId('ai-message-m-3')).getByText('Can the delay be condoned?')).toBeTruthy();
    expect(screen.queryByTestId('ai-streaming')).toBeNull();
    expect(screen.getByTestId('ai-send')).toBeTruthy();
  });

  it('stops reading on request and reloads the conversation the server keeps', async () => {
    status = makeStatus({ streaming: true });
    const streaming = mockStreaming();
    const mock = mockApi();
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');
    const loads = calls(mock, 'GET', '/ai/conversations/c-1').length;

    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Explain limitation');
    await fireEvent.press(screen.getByTestId('ai-send'));
    await waitFor(() => expect(expoFetch).toHaveBeenCalledTimes(1));
    await act(async () => {
      streaming.current().push(sse('start', { conversation: makeConversation(), user_message: makeMessage({ uuid: 'm-3', role: 'user', content: 'Explain limitation' }) }));
      streaming.current().push(sse('delta', { text: 'Limitation means' }));
    });
    await screen.findByTestId('ai-streaming');

    await fireEvent.press(screen.getByTestId('ai-stop'));
    expect(await screen.findByText(/You stopped the answer/)).toBeTruthy();
    await waitFor(() => expect(calls(mock, 'GET', '/ai/conversations/c-1').length).toBeGreaterThan(loads));
    expect(screen.queryByTestId('ai-streaming')).toBeNull();
    // The question was accepted by the server, so the composer is not refilled.
    expect(screen.getByTestId('ai-composer').props.value).toBe('');
  });

  it('shows refusals sent before the stream as translated errors', async () => {
    status = makeStatus({ streaming: true });
    expoFetch.mockResolvedValue({
      ok: false,
      status: 503,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve({ success: false, code: 'ai_local_unavailable', message: 'Local AI unavailable' }),
    });
    mockApi();
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Summarise');
    await fireEvent.press(screen.getByTestId('ai-send'));
    expect(await screen.findByTestId('ai-send-error')).toHaveTextContent(/need the local AI model/);
    expect(screen.getByTestId('ai-composer').props.value).toBe('Summarise');
  });

  it('falls back to the JSON request when streaming cannot start', async () => {
    status = makeStatus({ streaming: true });
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations/c-1/messages') {
        return ok(
          {
            conversation: makeConversation({ message_count: 4 }),
            messages: [makeMessage({ uuid: 'q-1', role: 'user', content: 'Hello' }), makeMessage({ uuid: 'a-1', content: 'Answer without streaming.' })],
          },
          201,
        );
      }
      return undefined;
    });
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Hello');
    await fireEvent.press(screen.getByTestId('ai-send'));
    expect(await screen.findByText('Answer without streaming.')).toBeTruthy();
    expect(expoFetch).toHaveBeenCalledTimes(1);
    expect(lastBody(mock, 'POST', '/ai/conversations/c-1/messages')).toEqual({ content: 'Hello' });
  });
});

// ── New conversation ──────────────────────────────────────────────────────

describe('new conversation kinds', () => {
  it('starts a case conversation with a prepared task from ?case=', async () => {
    const created = makeConversation({ uuid: 'c-new', title: 'Case summary', kind: 'case', context: caseContext });
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        return ok(
          {
            conversation: created,
            messages: [
              makeMessage({ uuid: 'q-1', role: 'user', content: null, action: 'case_summary', provider: null, provider_label: null }),
              makeMessage({ uuid: 'a-1', content: 'The case concerns an FIR under the BNS.' }),
            ],
          },
          201,
        );
      }
      return undefined;
    });
    await open('/advocate/ai/new?case=case-1');

    expect(within(await screen.findByTestId('picked-case')).getByText('Sharma v. State of UP')).toBeTruthy();
    expect(screen.getByTestId('ai-setup-mode')).toHaveTextContent('About a case');
    expect(screen.getByTestId('ai-search-mode')).toHaveTextContent('Documents are searched by meaning (local embedding model).');
    await fireEvent.press(screen.getByTestId('ai-action-case_summary'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/c-new'));
    expect(lastBody(mock, 'POST', '/ai/conversations')).toEqual({ action: 'case_summary', language: 'auto', kind: 'case', case: 'case-1' });
    expect(within(await screen.findByTestId('ai-message-q-1')).getByText('Summarise the case')).toBeTruthy();
    expect(screen.getByTestId('ai-kind')).toHaveTextContent('About a case');
    expect(screen.getByTestId('ai-limitations')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('ai-context-case'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/cases/case-1'));
  });

  it('picks a case and one of its documents, then asks a question about the document', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        return ok(
          {
            conversation: makeConversation({ uuid: 'c-doc', kind: 'document', context: { case: caseContext.case, document: { uuid: 'doc-1', title: 'FIR copy', case_uuid: 'case-1' } } }),
            messages: [makeMessage({ uuid: 'q-1', role: 'user', content: 'Who is the complainant?' }), makeMessage({ uuid: 'a-1', content: 'The complainant is Ravi.' })],
          },
          201,
        );
      }
      return undefined;
    });
    await open('/advocate/ai/new');
    // "+" beside the composer chooses what the question is about; a document question needs a document first.
    await fireEvent.press(await screen.findByTestId('ai-attach'));
    await fireEvent.press(screen.getByRole('radio', { name: 'About a document' }));
    expect(screen.getByTestId('ai-setup-mode')).toHaveTextContent('About a document');
    expect(screen.getByTestId('ai-composer').props.editable).toBe(false);

    await fireEvent.press(await screen.findByRole('button', { name: 'Choose Sharma v. State of UP' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Choose FIR copy' }));
    expect(screen.getByTestId('ai-picked-document')).toBeTruthy();
    expect(screen.getByTestId('ai-action-document_summary')).toBeTruthy();
    expect(screen.queryByTestId('ai-action-case_summary')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Who is the complainant?');
    await fireEvent.press(screen.getByTestId('ai-send'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/c-doc'));
    expect(lastBody(mock, 'POST', '/ai/conversations')).toEqual({ content: 'Who is the complainant?', language: 'auto', kind: 'document', document: 'doc-1' });
    expect(within(await screen.findByTestId('ai-context-document')).getByText('FIR copy')).toBeTruthy();
  });

  it('explains a law section with the act and section', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        return ok(
          {
            conversation: makeConversation({ uuid: 'c-law', title: 'BNS 103' }),
            messages: [
              makeMessage({ uuid: 'q-1', role: 'user', content: null, action: 'explain_law', params: { act: 'BNS', section: '103' } }),
              makeMessage({ uuid: 'a-1', content: 'Section 103 of the BNS punishes murder.' }),
            ],
          },
          201,
        );
      }
      return undefined;
    });
    await open('/advocate/ai/new');
    await fireEvent.press(await screen.findByTestId('ai-attach'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Explain a law section' }));
    expect(screen.queryByTestId('ai-composer')).toBeNull();
    expect(screen.getByTestId('ai-law-submit')).toBeDisabled();

    await fireEvent.changeText(screen.getByTestId('ai-law-act'), 'BNS');
    await fireEvent.changeText(screen.getByTestId('ai-law-section'), '103');
    await fireEvent.press(screen.getByTestId('ai-law-submit'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/c-law'));
    expect(lastBody(mock, 'POST', '/ai/conversations')).toEqual({ action: 'explain_law', params: { act: 'BNS', section: '103' }, language: 'auto' });
    expect(within(await screen.findByTestId('ai-message-q-1')).getByText('Explain section 103 of BNS')).toBeTruthy();
  });

  it('keeps case and document questions off honestly when the local AI model is unavailable', async () => {
    status = makeStatus({ local_available: false, case_ai_available: false, document_search: 'unavailable' });
    mockApi();
    await open('/advocate/ai/new');
    await fireEvent.press(await screen.findByTestId('ai-attach'));
    expect(await screen.findByTestId('ai-case-unavailable')).toHaveTextContent(/never goes to external providers/);
    expect(screen.getByRole('radio', { name: 'About a case' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'About a document' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'General question' })).toBeSelected();
  });
});

// ── Answers: citations, sources, library ─────────────────────────────────

describe('grounded answers', () => {
  const grounded = () =>
    makeMessage({
      uuid: 'm-2',
      content: 'Section 103 of the BNS applies. See also (2017) 10 SCC 1 and the FIR.',
      partial: true,
      sources: [
        { type: 'case', uuid: 'case-1', title: 'Sharma v. State of UP', label: 'Case record', excerpt: 'Criminal appeal' },
        { type: 'document', uuid: 'doc-1', title: 'FIR copy', label: 'Passage 3', excerpt: 'The complainant stated…' },
      ],
      citations: [
        { text: 'Section 103 of the BNS', kind: 'statute', status: 'verified', act: 'BNS', section: '103', source: { type: 'library', uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', section: '103', heading: 'Punishment for murder' } },
        { text: '(2017) 10 SCC 1', kind: 'judgment', status: 'not_verified' },
        { text: 'Ravi v. State', kind: 'judgment', status: 'verified', source: { type: 'document', uuid: 'doc-1', title: 'FIR copy' } },
      ],
      verification: { verified: 2, not_verified: 1 },
    });

  function caseConversationApi() {
    return mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/c-1') {
        return ok({ conversation: makeConversation({ kind: 'case', context: caseContext }), messages: [history()[0], grounded()] });
      }
      if (method === 'GET' && path === '/ai/library/lib-1') return ok(makeLibrary());
      return undefined;
    });
  }

  it('marks verified and not verified references, the partial reading and the sources', async () => {
    caseConversationApi();
    await open('/advocate/ai/c-1');
    const answer = within(await screen.findByTestId('ai-message-m-2'));

    expect(answer.getByText('2 verified · 1 not verified')).toBeTruthy();
    expect(within(answer.getByTestId('ai-citation-0')).getByText('Verified')).toBeTruthy();
    expect(within(answer.getByTestId('ai-citation-1')).getByText('Not verified — check the source')).toBeTruthy();
    expect(within(answer.getByTestId('ai-citation-1')).queryByRole('link')).toBeNull();
    expect(answer.getByTestId('ai-partial')).toHaveTextContent(/Only part of this long document was read/);
    expect(screen.getByTestId('ai-limitations')).toBeTruthy();
    expect(screen.getByTestId('ai-action-court_questions')).toBeTruthy();

    expect(answer.queryByText('The complainant stated…')).toBeNull();
    await fireEvent.press(answer.getByTestId('ai-sources-toggle'));
    expect(answer.getByText('The complainant stated…')).toBeTruthy();
    expect(answer.getByText('Document · Passage 3')).toBeTruthy();
  });

  it('opens a verified library citation in the library viewer at its section', async () => {
    const mock = caseConversationApi();
    await open('/advocate/ai/c-1');
    await fireEvent.press(within(await screen.findByTestId('ai-message-m-2')).getByTestId('ai-citation-open-0'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/library/lib-1'));
    expect(await screen.findByText('Bharatiya Nyaya Sanhita, 2023')).toBeTruthy();
    expect(calls(mock, 'GET', '/ai/library/lib-1').at(-1)!.url.searchParams.get('section')).toBe('103');
    expect(within(screen.getByTestId('ai-library-section-103')).getByText('Section 103 — Punishment for murder')).toBeTruthy();
  });

  it('says when a cited act is repealed or only a link in the library, with its official page', async () => {
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const law = {
      uuid: 'lib-ipc',
      title: 'The Indian Penal Code, 1860',
      url: 'https://indiacode.gov.in/act/0a10cc58-673f-4432-8b71-0e9e758814a5',
      text_status: 'link_only' as const,
      status: 'repealed' as const,
      repealed_on: '2024-07-01',
      repealed_by: 'The Bharatiya Nyaya Sanhita, 2023',
    };
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/c-1') {
        return ok({
          conversation: makeConversation(),
          messages: [
            history()[0],
            makeMessage({
              uuid: 'm-2',
              content: 'Murder was punishable under Section 302 of the Indian Penal Code; see now Section 103 of the BNS.',
              citations: [
                { text: 'Section 302 of the Indian Penal Code', kind: 'statute', status: 'not_verified', act: 'Indian Penal Code', section: '302', law },
                {
                  text: 'Section 103 of the BNS',
                  kind: 'statute',
                  status: 'verified',
                  section: '103',
                  source: { type: 'library', uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', section: '103' },
                  law: { uuid: 'lib-1', title: 'Bharatiya Nyaya Sanhita, 2023', text_status: 'imported', status: 'in_force' },
                },
              ],
              verification: { verified: 1, not_verified: 1 },
              // Written by the server (ProvisionGuard): the label is the app's own, in the interface language.
              provider: 'library',
              provider_label: 'label from the server',
              model: null,
            }),
          ],
        });
      }
      return undefined;
    });
    await open('/advocate/ai/c-1');
    const answer = within(await screen.findByTestId('ai-message-m-2'));
    expect(answer.getByTestId('ai-message-provider')).toHaveTextContent('Answered by the reference library (not written by AI)');

    expect(within(answer.getByTestId('ai-citation-0')).getByText('Not verified — check the source')).toBeTruthy();
    expect(answer.getByTestId('ai-citation-repealed-0')).toHaveTextContent('Repealed');
    expect(answer.getByTestId('ai-citation-link-only-0')).toHaveTextContent('Text not imported');
    expect(answer.getByTestId('ai-citation-repeal-line-0')).toHaveTextContent(
      'The Indian Penal Code, 1860: Repealed with effect from 1 Jul 2024 by The Bharatiya Nyaya Sanhita, 2023.',
    );
    expect(answer.getByTestId('ai-citation-law-0')).toHaveTextContent(/has the official link to The Indian Penal Code, 1860 but not its text/);
    expect(answer.queryByTestId('ai-citation-open-0')).toBeNull();
    await fireEvent.press(answer.getByTestId('ai-citation-official-0'));
    expect(openUrl).toHaveBeenCalledWith(law.url);

    // A verified reference to an act in force carries no warning.
    expect(answer.queryByTestId('ai-citation-repealed-1')).toBeNull();
    expect(answer.queryByTestId('ai-citation-link-only-1')).toBeNull();
    expect(answer.queryByTestId('ai-citation-law-1')).toBeNull();
    expect(answer.getByTestId('ai-citation-open-1')).toBeTruthy();
    openUrl.mockRestore();
  });

  it('opens a citation found in a case document on the document screen', async () => {
    caseConversationApi();
    await open('/advocate/ai/c-1');
    await fireEvent.press(within(await screen.findByTestId('ai-message-m-2')).getByTestId('ai-citation-open-2'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/documents/doc-1'));
  });
});

describe('legal library viewer', () => {
  it('shows one section, then all sections, with the official source', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/ai/library/lib-1') {
        return ok(
          search.get('section') === '103'
            ? makeLibrary()
            : makeLibrary({
                sections: [
                  { number: '101', heading: 'Murder', text: 'Except in the cases hereinafter excepted…' },
                  { number: '103', heading: 'Punishment for murder', text: 'Whoever commits murder shall be punished…' },
                ],
              }),
        );
      }
      return undefined;
    });
    await open('/advocate/ai/library/lib-1?section=103');

    expect(await screen.findByText('Section 103')).toBeTruthy();
    expect(screen.getByTestId('ai-library-notice')).toHaveTextContent(/imported from official or openly licensed sources/);
    expect(screen.getByText('भारतीय न्याय संहिता')).toBeTruthy();
    expect(screen.getByTestId('ai-library-source')).toBeTruthy();
    expect(screen.queryByTestId('ai-library-section-101')).toBeNull();

    await fireEvent.press(screen.getByTestId('ai-library-all'));
    expect(await screen.findByTestId('ai-library-section-101')).toBeTruthy();
    expect(screen.getByText('2 sections')).toBeTruthy();
    expect(calls(mock, 'GET', '/ai/library/lib-1').at(-1)!.url.searchParams.get('section')).toBeNull();
  });

  it('shows a judgment with its citations and court', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/ai/library/lib-2'
        ? ok(makeLibrary({ uuid: 'lib-2', kind: 'judgment', title: 'A v. B', short_name: null, citations: ['(2017) 10 SCC 1'], court: 'Supreme Court of India', sections: [], sections_count: 0, summary: 'Privacy is a fundamental right.' }))
        : undefined,
    );
    await open('/advocate/ai/library/lib-2');
    expect(await screen.findByText('A v. B')).toBeTruthy();
    expect(screen.getByText('(2017) 10 SCC 1')).toBeTruthy();
    expect(screen.getByText('Supreme Court of India')).toBeTruthy();
    expect(screen.getByText('Privacy is a fundamental right.')).toBeTruthy();
    expect(screen.queryByTestId('ai-library-sections')).toBeNull();
  });
});

describe('legal library viewer: status and judgment text', () => {
  it('shows a repealed act that is only a link without pretending to have its text', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/ai/library/lib-ipc'
        ? ok(
            makeLibrary({
              uuid: 'lib-ipc',
              title: 'The Indian Penal Code, 1860',
              short_name: 'IPC',
              year: 1860,
              aliases: [],
              sections: [],
              sections_count: 0,
              source_url: 'https://indiacode.gov.in/act/0a10cc58-673f-4432-8b71-0e9e758814a5',
              text_status: 'link_only',
              status: 'repealed',
              act_number: '45',
              enacted_on: '1860-10-06',
              repealed_on: '2024-07-01',
              repealed_by: 'The Bharatiya Nyaya Sanhita, 2023',
            }),
          )
        : undefined,
    );
    await open('/advocate/ai/library/lib-ipc?section=302');

    expect(await screen.findByText('The Indian Penal Code, 1860')).toBeTruthy();
    expect(screen.getByTestId('ai-library-repealed')).toHaveTextContent('Repealed');
    expect(screen.getByTestId('ai-library-link-only')).toHaveTextContent('Text not imported');
    expect(screen.getByTestId('ai-library-repeal-line')).toHaveTextContent('Repealed with effect from 1 Jul 2024 by The Bharatiya Nyaya Sanhita, 2023.');
    expect(screen.getByTestId('ai-library-link-only-note')).toHaveTextContent(/official link to The Indian Penal Code, 1860 but not its text/);
    expect(screen.queryByTestId('ai-library-notice')).toBeNull();
    expect(screen.getByText('Act 45 of 1860')).toBeTruthy();
    expect(screen.getByText('6 Oct 1860')).toBeTruthy();
    // No section list and no "section is missing" warning for an act whose text was never imported.
    expect(screen.queryByTestId('ai-library-sections')).toBeNull();
    expect(screen.getByTestId('ai-library-source')).toBeTruthy();
  });

  it('shows the beginning of a judgment, more on request, and says where the rest is', async () => {
    const body = `IN THE HIGH COURT OF DELHI ${'x'.repeat(3200)} LAST WORDS SENT`;
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/ai/library/lib-j'
        ? ok(
            makeLibrary({
              uuid: 'lib-j',
              kind: 'judgment',
              title: 'Asha Rani v. State of NCT of Delhi',
              short_name: null,
              citations: [],
              case_number: 'CRL.M.C./1411/2023',
              court: 'High Court of Delhi',
              bench: 'A. JUDGE',
              decided_on: '2024-04-09',
              year: 2024,
              aliases: [],
              sections: [],
              sections_count: 0,
              text_status: 'imported',
              license: 'CC-BY-4.0',
              attribution: 'Indian High Court Judgments (AWS Open Data)',
              body,
              body_truncated: true,
              amendments: [],
            }),
          )
        : undefined,
    );
    await open('/advocate/ai/library/lib-j');

    expect(await screen.findByText('Asha Rani v. State of NCT of Delhi')).toBeTruthy();
    expect(screen.getByText('CRL.M.C./1411/2023')).toBeTruthy();
    expect(screen.getByText('A. JUDGE')).toBeTruthy();
    expect(screen.getByText('CC-BY-4.0 · Indian High Court Judgments (AWS Open Data)')).toBeTruthy();
    const text = screen.getByTestId('ai-library-body');
    expect(within(text).queryByText(/LAST WORDS SENT/)).toBeNull();
    expect(within(text).queryByText(/Read the rest at the official source/)).toBeNull();
    await fireEvent.press(screen.getByTestId('ai-library-body-toggle'));
    expect(within(text).getByText(/LAST WORDS SENT/)).toBeTruthy();
    expect(within(text).getByText(/Read the rest at the official source/)).toBeTruthy();
  });
});

// ── Conversation list ────────────────────────────────────────────────────

describe('conversation list kinds', () => {
  it('shows kind badges with the context and filters by kind', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/ai/conversations') {
        const items = [makeConversation(), makeConversation({ uuid: 'c-2', title: 'Case summary', kind: 'case', context: caseContext })];
        return ok(page(search.get('kind') === 'case' ? items.slice(1) : items));
      }
      return undefined;
    });
    await open('/advocate/ai/history');
    const list = within(await screen.findByTestId('ai-conversations'));
    expect(list.getByTestId('ai-conversation-kind-c-1')).toHaveTextContent('General question');
    expect(list.getByTestId('ai-conversation-kind-c-2')).toHaveTextContent('About a case');
    expect(list.getByText('Sharma v. State of UP · Crl.A. 12/2026')).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId('ai-kind-filter')).getByRole('radio', { name: 'About a case' }));
    await waitFor(() => expect(calls(mock, 'GET', '/ai/conversations').at(-1)!.url.searchParams.get('kind')).toBe('case'));
    await waitFor(() => expect(screen.queryByText('Limitation for a money suit')).toBeNull());
  });
});

// ── Entry points ─────────────────────────────────────────────────────────

describe('Ask AI entry points', () => {
  it('opens a case conversation from the case screen', async () => {
    mockApi();
    await open('/advocate/cases/case-1');
    await fireEvent.press(await screen.findByTestId('ask-ai-case'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/new'));
    expect(within(await screen.findByTestId('picked-case')).getByText('Sharma v. State of UP')).toBeTruthy();
  });

  it('opens a document conversation from the document screen', async () => {
    mockApi();
    await open('/advocate/documents/doc-1');
    await fireEvent.press(await screen.findByTestId('ask-ai-document'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/new'));
    expect(within(await screen.findByTestId('ai-picked-document')).getByText('FIR copy')).toBeTruthy();
    expect(screen.getByTestId('ai-setup-mode')).toHaveTextContent('About a document');
  });

  it('is hidden without the assistant permission', async () => {
    const mock = mockApi();
    await open('/advocate/cases/case-1', advocate({ permissions: ['portal.advocate.access'] }));
    expect(await screen.findByTestId('case-detail')).toBeTruthy();
    expect(screen.queryByTestId('ask-ai-case')).toBeNull();
    expect(calls(mock, 'GET', '/ai/status')).toHaveLength(0);
  });

  it('stays disabled with the reason when the local AI model is unavailable', async () => {
    status = makeStatus({ case_ai_available: false, local_available: false });
    mockApi();
    await open('/advocate/cases/case-1');
    expect(await screen.findByTestId('ask-ai-case-unavailable')).toHaveTextContent('Needs the local AI model, which is not available right now.');
    expect(screen.getByTestId('ask-ai-case')).toBeDisabled();
  });

  it('is hidden when the assistant is turned off', async () => {
    status = makeStatus({ available: false, reason: 'disabled', case_ai_available: false });
    const mock = mockApi();
    await open('/advocate/cases/case-1');
    expect(await screen.findByTestId('case-detail')).toBeTruthy();
    await waitFor(() => expect(calls(mock, 'GET', '/ai/status')).toHaveLength(1));
    expect(screen.queryByTestId('ask-ai-case')).toBeNull();
  });
});

describe('Hindi', () => {
  it('renders kinds and verification labels in Hindi', async () => {
    mockApi(({ method, path }) =>
      method === 'GET' && path === '/ai/conversations/c-1'
        ? ok({
            conversation: makeConversation({ kind: 'case', context: caseContext }),
            messages: [makeMessage({ uuid: 'm-2', content: 'उत्तर', citations: [{ text: 'धारा 103', kind: 'statute', status: 'not_verified' }], verification: { verified: 0, not_verified: 1 } })],
          })
        : undefined,
    );
    await act(() => i18n.changeLanguage('hi'));
    await open('/advocate/ai/c-1', advocate({ locale: 'hi' }));
    expect(await screen.findByText('सत्यापित नहीं — स्रोत जाँचें')).toBeTruthy();
    expect(screen.getByTestId('ai-kind')).toHaveTextContent('केस के बारे में');
  });
});
