import * as Clipboard from 'expo-clipboard';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AiConversationRoute from '@/app/advocate/ai/[uuid]';
import AiHistory from '@/app/advocate/ai/history';
import AiHome from '@/app/advocate/ai/index';
import AiLayout from '@/app/advocate/ai/_layout';
import NewAiConversation from '@/app/advocate/ai/new';
import SettingsLayout from '@/app/advocate/settings/_layout';
import SettingsIndex from '@/app/advocate/settings/index';
import { richBlocks } from '@/features/ai/components';
import { aiRequestError, DEFAULT_AI_LANGUAGE, messageErrorText, uiAiLanguage } from '@/features/ai/format';
import type { AiConversation, AiMessage, AiStatus } from '@/features/ai/types';
import type { AuthUser } from '@/features/auth/types';
import { ApiError } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import * as deviceLayout from '@/navigation/deviceLayout';
import { makeUser, rootLayoutFor } from '@/test/utils';

// ── API stub ─────────────────────────────────────────────────────────────

interface ApiRequest {
  method: string;
  path: string;
  search: URLSearchParams;
  body: Record<string, unknown> | undefined;
}
type Result = { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }> | undefined;
type Handler = (request: ApiRequest) => Result;

const ok = <T,>(data: T, status = 200) => ({ status, body: { success: true, data } });
const fail = (status: number, code: string, message = 'Refused', meta?: Record<string, unknown>) => ({
  status,
  body: { success: false, code, message, ...(meta ? { meta } : {}) },
});

function mockApi(handler: Handler = () => undefined): jest.Mock {
  const mock = jest.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const request = { method, path, search: url.searchParams, body };
    const result = (await handler(request)) ?? (await world(request));
    if (!result) throw new Error(`Unmocked request: ${method} ${path}`);
    const status = result.status ?? 200;
    return { ok: status < 400, status, json: () => Promise.resolve(result.body) } as Response;
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

const calls = (mock: jest.Mock, method: string, path: string) =>
  mock.mock.calls
    .map(([input, init]) => ({ url: new URL(String(input)), init: init as RequestInit | undefined }))
    .filter(({ url, init }) => (init?.method ?? 'GET').toUpperCase() === method && url.pathname.endsWith(path));
const lastBody = (mock: jest.Mock, method: string, path: string) => JSON.parse(String(calls(mock, method, path).at(-1)!.init?.body));

// ── Fixtures ─────────────────────────────────────────────────────────────

function makeStatus(overrides: Partial<AiStatus> = {}): AiStatus {
  return {
    available: true,
    reason: null,
    uses_external_provider: true,
    external_consent_at: '2026-12-08T10:00:00+00:00',
    providers: [
      { provider: 'claude', label: 'Claude', external: true },
      { provider: 'ollama', label: 'Ollama', external: false },
    ],
    languages: ['en', 'hi'],
    max_message_length: 8000,
    case_data_shared: false,
    local_available: false,
    case_ai_available: false,
    document_search: 'unavailable',
    library: { acts: 0, judgments: 0 },
    actions: { general: ['explain_law'], case: ['case_summary', 'court_questions', 'case_preparation'], document: ['document_summary', 'document_analysis'] },
    // Phase 09 tests use the plain JSON request; streaming is covered in legal-ai.test.tsx.
    streaming: false,
    usage: {
      daily: { requests: 3, request_limit: 50, tokens: 1200, token_limit: 200000, resets_at: '2026-12-09T18:30:00+00:00' },
      monthly: { requests: 9, request_limit: null, tokens: 5400, token_limit: null, resets_at: '2026-12-31T18:30:00+00:00' },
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
    last_message_at: '2026-12-08T10:05:00+00:00',
    created_at: '2026-12-08T10:00:00+00:00',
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
    provider: null,
    provider_label: null,
    model: null,
    used_fallback: false,
    input_tokens: null,
    output_tokens: null,
    action: null,
    params: null,
    sources: [],
    citations: [],
    verification: { verified: 0, not_verified: 0 },
    partial: false,
    created_at: '2026-12-08T10:05:00+00:00',
    ...overrides,
  };
}

const history = (): AiMessage[] => [
  makeMessage({ uuid: 'm-1', role: 'user', content: 'What is the limitation period for a money suit?' }),
  makeMessage({
    uuid: 'm-2',
    content: 'Generally three years under Article 113 of the Limitation Act, 1963.',
    provider: 'ollama',
    provider_label: 'Ollama',
    model: 'llama3.1',
    used_fallback: true,
  }),
];

const pagination = (page = 1, total = 1, lastPage = 1) => ({ page, per_page: 15, total, last_page: lastPage });

/** Turn returned by POST …/messages: the question and the answer. */
function turn(question: string, answer: Partial<AiMessage>, conversation: Partial<AiConversation> = {}) {
  return {
    conversation: makeConversation({ message_count: 4, ...conversation }),
    messages: [
      makeMessage({ uuid: `q-${question.length}`, role: 'user', content: question }),
      makeMessage({ uuid: `a-${question.length}`, provider: 'claude', provider_label: 'Claude', ...answer }),
    ],
  };
}

function world({ method, path }: ApiRequest): Result {
  if (method === 'GET' && path === '/ai/status') return ok(makeStatus());
  if (method === 'GET' && path === '/ai/conversations') return ok({ items: [makeConversation()], pagination: pagination() });
  if (method === 'GET' && path === '/ai/conversations/c-1') return ok({ conversation: makeConversation(), messages: history() });
  return undefined;
}

// ── Routes ───────────────────────────────────────────────────────────────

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
    'advocate/cases': stub('cases'),
    'advocate/hearings': stub('hearings'),
    'advocate/clients': stub('clients'),
    'advocate/documents': stub('documents'),
    'advocate/settings/_layout': SettingsLayout,
    'advocate/settings/index': SettingsIndex,
    'advocate/ai/_layout': AiLayout,
    'advocate/ai/index': AiHome,
    'advocate/ai/history': AiHistory,
    'advocate/ai/new': NewAiConversation,
    'advocate/ai/[uuid]': AiConversationRoute,
  };
}

const advocate = (overrides: Partial<AuthUser> = {}) => makeUser(['advocate'], { name: 'Asha Verma', permissions: ['portal.advocate.access', 'ai.assistant.use'], ...overrides });
const open = (url: string, user: AuthUser = advocate()) => renderRouter(routes(user), { initialUrl: url });

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

// ── Home: status, consent, usage, conversations ─────────────────────────

describe('Legal AI home', () => {
  it('opens at its own address (the entry point is the button on the home screen, not More)', async () => {
    mockApi();
    await open('/advocate/settings');
    expect(await screen.findByTestId('account-screen')).toBeTruthy();
    expect(screen.queryByTestId('more-legal-ai')).toBeNull();
    await open('/advocate/ai');
    expect(await screen.findByTestId('ai-welcome')).toBeTruthy();
    expect(screen.getByText('Hi, Asha')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ai-history-button'));
    expect(await screen.findByTestId('ai-history')).toBeTruthy();
    expect(screen).toHavePathname('/advocate/ai/history');
  });

  it('hides the Settings entry without the ai.assistant.use permission', async () => {
    mockApi();
    await open('/advocate/settings', advocate({ permissions: [] }));
    expect(await screen.findByTestId('account-screen')).toBeTruthy();
    expect(screen.queryByTestId('more-legal-ai')).toBeNull();
  });

  it('lists conversations, shows usage and the disclaimer, and searches after typing stops', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/ai/conversations') {
        const items = search.get('search') === 'bail' ? [] : [makeConversation(), makeConversation({ uuid: 'c-2', title: 'जमानत की शर्तें', language: 'hi', message_count: 1 })];
        return ok({ items, pagination: pagination(1, items.length) });
      }
      return undefined;
    });
    await open('/advocate/ai/history');

    const list = await screen.findByTestId('ai-conversations');
    expect(within(list).getByText('Limitation for a money suit')).toBeTruthy();
    expect(within(list).getByText('जमानत की शर्तें')).toBeTruthy();
    expect(within(list).getByText('हिन्दी')).toBeTruthy();
    expect(within(list).getByText(/^2 messages/)).toBeTruthy();
    expect(screen.getByTestId('ai-disclaimer')).toBeTruthy();
    expect(within(screen.getByTestId('ai-usage-daily')).getByText('3 of 50 requests')).toBeTruthy();
    expect(within(screen.getByTestId('ai-usage-monthly')).getByText('9 requests · no limit')).toBeTruthy();
    expect(within(screen.getByTestId('ai-consent-given')).getByText(/Claude/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('ai-search'), 'bail');
    await act(() => jest.advanceTimersByTime(400));
    expect(await screen.findByText('No matching conversations')).toBeTruthy();
    expect(calls(mock, 'GET', '/ai/conversations').at(-1)!.url.searchParams.get('search')).toBe('bail');
  });

  it('pages through conversations', async () => {
    const mock = mockApi(({ method, path, search }) => {
      if (method === 'GET' && path === '/ai/conversations') {
        const page = Number(search.get('page') ?? 1);
        return ok({ items: [makeConversation({ uuid: `c-p${page}`, title: `Question page ${page}` })], pagination: pagination(page, 16, 2) });
      }
      return undefined;
    });
    await open('/advocate/ai/history');
    expect(await screen.findByText('Question page 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Question page 2')).toBeTruthy();
    expect(calls(mock, 'GET', '/ai/conversations').at(-1)!.url.searchParams.get('page')).toBe('2');
  });

  it('asks for the external-provider notice before the assistant can be used', async () => {
    let consent: string | null = null;
    const mock = mockApi(({ method, path }) => {
      const status = () =>
        makeStatus(consent ? { external_consent_at: consent } : { available: false, reason: 'consent_required', external_consent_at: null, providers: [{ provider: 'claude', label: 'Claude', external: true }] });
      if (method === 'GET' && path === '/ai/status') return ok(status());
      if (method === 'POST' && path === '/ai/consent') {
        consent = '2026-12-09T08:00:00+00:00';
        return ok(status());
      }
      return undefined;
    });
    await open('/advocate/ai/history');

    const card = within(await screen.findByTestId('ai-consent'));
    expect(card.getByText('Messages you send here are processed by: Claude.')).toBeTruthy();
    expect(card.getByText(/No case, client or document data is sent automatically/)).toBeTruthy();
    expect(card.getByText(/Do not paste confidential client information/)).toBeTruthy();
    expect(screen.getByTestId('ai-unavailable')).toHaveTextContent(/Confirm the notice about external AI providers/);
    expect(screen.getByTestId('ai-new-conversation')).toBeDisabled();
    expect(card.getByTestId('ai-consent-accept')).toBeDisabled();

    await fireEvent(card.getByTestId('ai-consent-switch'), 'valueChange', true);
    await fireEvent.press(card.getByTestId('ai-consent-accept'));
    await waitFor(() => expect(calls(mock, 'POST', '/ai/consent')).toHaveLength(1));
    expect(lastBody(mock, 'POST', '/ai/consent')).toEqual({ accepted: true });
    expect(await screen.findByTestId('ai-consent-given')).toBeTruthy();
    expect(screen.queryByTestId('ai-unavailable')).toBeNull();
    expect(screen.getByTestId('ai-new-conversation')).toBeEnabled();
  });

  it('withdraws the confirmation after asking', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'DELETE' && path === '/ai/consent') return ok(makeStatus({ external_consent_at: null }));
      return undefined;
    });
    await open('/advocate/ai/history');
    await fireEvent.press(within(await screen.findByTestId('ai-consent-given')).getByRole('button', { name: 'Withdraw confirmation' }));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(calls(mock, 'DELETE', '/ai/consent')).toHaveLength(1));
    expect(await screen.findByTestId('ai-consent')).toBeTruthy();
  });

  it('says honestly when no provider is set up', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/status') return ok(makeStatus({ available: false, reason: 'not_configured', uses_external_provider: false, external_consent_at: null }));
      if (method === 'GET' && path === '/ai/conversations') return ok({ items: [], pagination: pagination(1, 0) });
      return undefined;
    });
    await open('/advocate/ai/history');
    expect(await screen.findByText('No AI provider is set up yet. The platform administrator needs to configure one.')).toBeTruthy();
    expect(screen.getByText('No conversations yet')).toBeTruthy();
    expect(screen.getByTestId('ai-new-conversation')).toBeDisabled();
    expect(screen.queryByTestId('ai-consent')).toBeNull();
  });
});

// ── Layout ───────────────────────────────────────────────────────────────

describe('Legal AI layout', () => {
  it.each([
    ['one column on a phone', 375, 812, 'ai-columns-single', 'ai-columns-two'],
    ['status beside the list on a portrait tablet', 768, 1024, 'ai-columns-two', 'ai-columns-single'],
    ['status beside the list in landscape', 1024, 768, 'ai-columns-two', 'ai-columns-single'],
  ])('uses %s', async (_label, width, height, shown, hidden) => {
    const layout = jest.spyOn(deviceLayout, 'useDeviceLayout').mockReturnValue(deviceLayout.getDeviceLayout(width, height));
    mockApi();
    await open('/advocate/ai/history');
    expect(await screen.findByTestId('ai-conversations')).toBeTruthy();
    expect(screen.getByTestId(shown)).toBeTruthy();
    expect(screen.queryByTestId(hidden)).toBeNull();
    layout.mockRestore();
  });
});

// ── Conversation ─────────────────────────────────────────────────────────

describe('Legal AI conversation', () => {
  it('shows the history with the provider and a fallback note', async () => {
    mockApi();
    await open('/advocate/ai/c-1');
    const answer = within(await screen.findByTestId('ai-message-m-2'));
    expect(answer.getByText(/Article 113 of the Limitation Act/)).toBeTruthy();
    expect(answer.getByText('Answered by Ollama')).toBeTruthy();
    expect(answer.getByText('Fallback provider used')).toBeTruthy();
    expect(within(screen.getByTestId('ai-message-m-1')).getByText('What is the limitation period for a money suit?')).toBeTruthy();
    expect(within(screen.getByTestId('ai-message-m-1')).queryByText(/Answered by/)).toBeNull();
    // Answers can be copied; questions cannot.
    expect(screen.queryByTestId('ai-copy-m-1')).toBeNull();
    await fireEvent.press(screen.getByTestId('ai-copy-m-2'));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expect.stringContaining('Article 113 of the Limitation Act')));
    expect(await screen.findByText('Answer copied')).toBeTruthy();
  });

  it('sends a question, shows "thinking" while waiting, then the answer', async () => {
    let release: (value: { status?: number; body: unknown }) => void = () => undefined;
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations/c-1/messages') {
        return new Promise((resolve) => {
          release = resolve;
        });
      }
      return undefined;
    });
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');

    expect(screen.getByTestId('ai-send')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Can the delay be condoned?');
    expect(screen.getByTestId('ai-send')).toBeEnabled();
    await fireEvent.press(screen.getByTestId('ai-send'));

    expect(await screen.findByTestId('ai-thinking')).toBeTruthy();
    expect(within(screen.getByTestId('ai-pending-question')).getByText('Can the delay be condoned?')).toBeTruthy();
    expect(screen.getByTestId('ai-composer').props.value).toBe('');
    expect(screen.getByTestId('ai-send')).toBeDisabled();
    expect(lastBody(mock, 'POST', '/ai/conversations/c-1/messages')).toEqual({ content: 'Can the delay be condoned?' });

    await act(async () => release(ok(turn('Can the delay be condoned?', { content: 'Under section 5, only for appeals and applications.' }), 201)));
    expect(await screen.findByText('Under section 5, only for appeals and applications.')).toBeTruthy();
    expect(screen.queryByTestId('ai-thinking')).toBeNull();
    expect(screen.getByText('Answered by Claude')).toBeTruthy();
  });

  it('shows a failed answer with its translated reason and sends the question again', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/conversations/c-1') {
        return ok({
          conversation: makeConversation(),
          messages: [
            ...history(),
            makeMessage({ uuid: 'm-3', role: 'user', content: 'Is a cheque bounce a criminal offence?' }),
            makeMessage({ uuid: 'm-4', status: 'failed', error_code: 'timeout', provider: 'claude', provider_label: 'Claude' }),
          ],
        });
      }
      if (method === 'POST' && path === '/ai/conversations/c-1/messages') {
        return ok(turn('Is a cheque bounce a criminal offence?', { content: 'Yes, under section 138 of the Negotiable Instruments Act.' }), 201);
      }
      return undefined;
    });
    await open('/advocate/ai/c-1');

    const failed = within(await screen.findByTestId('ai-message-m-4'));
    expect(failed.getByText('No answer')).toBeTruthy();
    expect(failed.getByText('The AI provider took too long to answer.')).toBeTruthy();
    // Only the latest failed answer offers a retry; older answers have none.
    expect(screen.getAllByTestId('ai-retry')).toHaveLength(1);

    await fireEvent.press(failed.getByTestId('ai-retry'));
    await waitFor(() => expect(calls(mock, 'POST', '/ai/conversations/c-1/messages')).toHaveLength(1));
    expect(lastBody(mock, 'POST', '/ai/conversations/c-1/messages')).toEqual({ content: 'Is a cheque bounce a criminal offence?' });
    expect(await screen.findByText('Yes, under section 138 of the Negotiable Instruments Act.')).toBeTruthy();
    expect(screen.queryByTestId('ai-retry')).toBeNull();
  });

  it('explains a reached limit with its reset time and keeps the question', async () => {
    mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations/c-1/messages') {
        return fail(429, 'ai_limit_reached', 'Limit reached', { limit: 'daily_requests', resets_at: '2026-12-09T18:30:00+00:00' });
      }
      return undefined;
    });
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'One more question');
    await fireEvent.press(screen.getByTestId('ai-send'));

    expect(await screen.findByTestId('ai-send-error')).toHaveTextContent(/You have reached your daily request limit\. It resets /);
    expect(screen.getByTestId('ai-composer').props.value).toBe('One more question');
  });

  it('translates consent and availability refusals', async () => {
    mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations/c-1/messages') return fail(503, 'ai_unavailable');
      return undefined;
    });
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Hello');
    await fireEvent.press(screen.getByTestId('ai-send'));
    expect(await screen.findByTestId('ai-send-error')).toHaveTextContent('No AI provider is available right now. Try again later.');
  });

  it('shows the consent card in a conversation and keeps sending off until confirmed', async () => {
    mockApi(({ method, path }) => {
      if (method === 'GET' && path === '/ai/status') return ok(makeStatus({ available: false, reason: 'consent_required', external_consent_at: null }));
      return undefined;
    });
    await open('/advocate/ai/c-1');
    expect(await screen.findByTestId('ai-consent')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'Hello');
    expect(screen.getByTestId('ai-send')).toBeDisabled();
  });

  it('starts a new conversation in the chosen language and opens it', async () => {
    const mock = mockApi(({ method, path }) => {
      if (method === 'POST' && path === '/ai/conversations') {
        return ok(turn('जमानत क्या है?', { content: 'जमानत एक अस्थायी रिहाई है।' }, { uuid: 'c-new', title: 'जमानत क्या है?', language: 'hi', message_count: 2 }), 201);
      }
      return undefined;
    });
    await open('/advocate/ai/new');

    expect(await screen.findByText('Hi, Asha')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ai-attach'));
    // Auto by default (the answer follows the language of the question); a language can be fixed.
    expect(screen.getByRole('radio', { name: 'Auto' })).toBeSelected();
    await fireEvent.press(screen.getByRole('radio', { name: 'हिन्दी' }));
    await fireEvent.changeText(screen.getByTestId('ai-composer'), 'जमानत क्या है?');
    await fireEvent.press(screen.getByTestId('ai-send'));

    await waitFor(() => expect(screen).toHavePathname('/advocate/ai/c-new'));
    expect(lastBody(mock, 'POST', '/ai/conversations')).toEqual({ content: 'जमानत क्या है?', language: 'hi' });
    expect(await screen.findByText('जमानत एक अस्थायी रिहाई है।')).toBeTruthy();
  });

  it('changes the answer language, renames and deletes after confirming', async () => {
    let conversation = makeConversation();
    const mock = mockApi(({ method, path, body }) => {
      if (method === 'GET' && path === '/ai/conversations/c-1') return ok({ conversation, messages: history() });
      if (method === 'PATCH' && path === '/ai/conversations/c-1') {
        conversation = { ...conversation, ...(body as Partial<AiConversation>) };
        return ok(conversation);
      }
      if (method === 'DELETE' && path === '/ai/conversations/c-1') return ok(null);
      return undefined;
    });
    await open('/advocate/ai/c-1');
    await screen.findByTestId('ai-message-m-2');

    // Language, rename and delete live in the options sheet behind the header's "⋮" button.
    await fireEvent.press(screen.getByTestId('ai-options-toggle'));
    await fireEvent.press(screen.getByRole('radio', { name: 'हिन्दी' }));
    await waitFor(() => expect(calls(mock, 'PATCH', '/ai/conversations/c-1')).toHaveLength(1));
    expect(lastBody(mock, 'PATCH', '/ai/conversations/c-1')).toEqual({ language: 'hi' });
    await waitFor(() => expect(screen.getByRole('radio', { name: 'हिन्दी' })).toBeSelected());
    await fireEvent.press(screen.getByRole('radio', { name: 'Auto' }));
    await waitFor(() => expect(lastBody(mock, 'PATCH', '/ai/conversations/c-1')).toEqual({ language: 'auto' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Auto' })).toBeSelected());

    await fireEvent.press(screen.getByTestId('ai-options-toggle'));
    await fireEvent.changeText(screen.getByTestId('ai-title-input'), 'Money suit limitation');
    await fireEvent.press(screen.getByTestId('ai-rename'));
    await waitFor(() => expect(lastBody(mock, 'PATCH', '/ai/conversations/c-1')).toEqual({ title: 'Money suit limitation' }));

    await fireEvent.press(screen.getByTestId('ai-options-toggle'));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete conversation' }));
    expect(screen.getByText(/This cannot be undone/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(calls(mock, 'DELETE', '/ai/conversations/c-1')).toHaveLength(1));
    await waitFor(() => expect(screen).toHavePathname('/advocate/ai'));
  });

  it('renders in Hindi', async () => {
    mockApi();
    await act(() => i18n.changeLanguage('hi'));
    await open('/advocate/ai/c-1', advocate({ locale: 'hi' }));
    expect(await screen.findByText('Ollama द्वारा उत्तर')).toBeTruthy();
    expect(screen.getByText('वैकल्पिक प्रदाता का उपयोग हुआ')).toBeTruthy();
  });
});

// ── Helpers ──────────────────────────────────────────────────────────────

describe('Legal AI helpers', () => {
  it('starts conversations on Auto and reads the app language as an answer language', () => {
    expect(DEFAULT_AI_LANGUAGE).toBe('auto');
    expect(uiAiLanguage('hi')).toBe('hi');
    expect(uiAiLanguage('hi-IN')).toBe('hi');
    expect(uiAiLanguage('en')).toBe('en');
    expect(uiAiLanguage(undefined)).toBe('en');
  });

  it('translates every provider error code and falls back for unknown ones', () => {
    const t = i18n.t.bind(i18n);
    expect(messageErrorText('refused', t)).toBe('The AI provider declined to answer this question.');
    expect(messageErrorText('something_new', t)).toBe('The AI provider returned an error.');
    expect(messageErrorText(null, t)).toBe('The AI provider returned an error.');
  });

  it('describes refused requests', () => {
    const t = i18n.t.bind(i18n);
    expect(aiRequestError(new ApiError('x', 403, 'ai_consent_required'), t, 'en')).toBe('Confirm the notice about external AI providers before asking.');
    expect(aiRequestError(new ApiError('x', 429, 'ai_limit_reached', undefined, { limit: 'monthly_tokens' }), t, 'en')).toBe('You have reached your monthly usage limit.');
    expect(aiRequestError(new ApiError('x', 429, 'too_many_requests'), t, 'en')).toMatch(/Too many messages/);
    expect(aiRequestError(new ApiError('Invalid', 422, 'validation_failed', { content: ['The content field is required.'] }), t, 'en')).toBe('The content field is required.');
    expect(aiRequestError(null, t, 'en')).toBeNull();
  });
});

describe('assistant answer formatting', () => {
  it('splits answers into paragraphs, bullet and numbered lists without interpreting HTML', () => {
    const text = 'Key points:\r\n\r\n*   First **point**\n- Second\n\n1. One\n2) Two\n<b>not html</b>';
    expect(richBlocks(text)).toEqual([
      { kind: 'p', lines: ['Key points:'] },
      { kind: 'ul', items: ['First **point**', 'Second'] },
      { kind: 'ol', items: ['One', 'Two'] },
      { kind: 'p', lines: ['<b>not html</b>'] },
    ]);
  });
});
