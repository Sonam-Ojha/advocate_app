import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import ClientSupportList from '@/app/client/settings/support/index';
import SupportTicket from '@/app/advocate/settings/support/[uuid]';
import SupportList from '@/app/advocate/settings/support/index';
import SupportNew from '@/app/advocate/settings/support/new';
import type { AuthUser } from '@/features/auth/types';
import { notificationHref } from '@/features/notifications/push';
import type { TicketDetail, TicketSummary } from '@/features/support/types';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, recordFormData, requestsTo, rootLayoutFor, type ApiHandler } from '@/test/utils';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(() => Promise.resolve(true)), shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-file-system', () => {
  const downloaded = { uri: 'file:///cache/documents/file', canPreview: jest.fn(() => Promise.resolve(true)), preview: jest.fn(() => Promise.resolve()) };
  class MockDirectory {
    exists = false;
    create() {}
    delete() {}
  }
  class MockFile {
    static downloadFileAsync = jest.fn(() => Promise.resolve(downloaded));
  }
  return { Directory: MockDirectory, File: MockFile, Paths: { cache: 'file:///cache' } };
});

const DocumentPicker = jest.requireMock('expo-document-picker') as { getDocumentAsync: jest.Mock };
const FileSystem = jest.requireMock('expo-file-system') as { File: { downloadFileAsync: jest.Mock } };

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const OPTIONS = { categories: ['account', 'billing', 'technical', 'verification', 'ai', 'courts', 'other'], statuses: [], max_files: 3, max_upload_mb: 10, file_types: ['pdf', 'jpg'], reopen_days: 7 };

function summary(overrides: Partial<TicketSummary> = {}): TicketSummary {
  return {
    uuid: 'tkt-1',
    number: 'ST-000042',
    category: 'technical',
    subject: 'Upload fails',
    status: 'open',
    created_at: '2026-12-10T05:00:00+00:00',
    last_activity_at: '2026-12-11T05:00:00+00:00',
    resolved_at: null,
    closed_at: null,
    ...overrides,
  };
}

function detail(overrides: Partial<TicketDetail> = {}): TicketDetail {
  return {
    ...summary(),
    can_reply: true,
    can_reopen: false,
    reopen_until: null,
    can_rate: false,
    rating: null,
    messages: [
      { uuid: 'msg-1', author: 'you', body: 'The upload button does nothing.', created_at: '2026-12-10T05:00:00+00:00', attachments: [{ uuid: 'att-1', name: 'screen.png', mime_type: 'image/png', size_bytes: 1200, kind: 'image' }] },
      { uuid: 'msg-2', author: 'support', body: 'Which browser do you use?', created_at: '2026-12-11T05:00:00+00:00', attachments: [] },
    ],
    ...overrides,
  };
}

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/support/index': SupportList,
    'advocate/settings/support/new': SupportNew,
    'advocate/settings/support/[uuid]': SupportTicket,
    'client/settings/_layout': SectionStack,
    'client/settings/support/index': ClientSupportList,
  };
}

let appended: [string, unknown][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  appended = recordFormData();
});
afterEach(() => jest.restoreAllMocks());

describe('support tickets', () => {
  it('lists my tickets and filters by status', async () => {
    const api = mockApiHandler(({ method, path, search }) => {
      if (method === 'GET' && path === '/support/tickets') {
        const items = search.get('status') === 'resolved' ? [] : [summary()];
        return ok({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 }, options: OPTIONS });
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/support' });
    const row = await screen.findByTestId('ticket-row-tkt-1');
    expect(within(row).getByText('Upload fails')).toBeTruthy();
    expect(within(row).getByText('ST-000042 · Technical problem')).toBeTruthy();
    expect(within(row).getByText('Open')).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId('ticket-status-filter')).getByText('Resolved'));
    expect(await screen.findByText('No tickets with this status')).toBeTruthy();
    expect(requestsTo(api, 'GET', '/support/tickets').some(({ url }) => url.searchParams.get('status') === 'resolved')).toBe(true);
  });

  it('creates a ticket with a file (multipart) and opens it', async () => {
    DocumentPicker.getDocumentAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///error.pdf', name: 'error.pdf', mimeType: 'application/pdf', size: 2048 }] });
    const handler: ApiHandler = ({ method, path }) => {
      if (method === 'GET' && path === '/support/options') return ok(OPTIONS);
      if (method === 'POST' && path === '/support/tickets') return { status: 201, body: { success: true, data: detail() } };
      if (method === 'GET' && path === '/support/tickets/tkt-1') return ok(detail());
      return undefined;
    };
    const api = mockApiHandler(handler);
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/support/new' });
    await screen.findByTestId('support-new-screen');

    // Required fields first.
    await fireEvent.press(screen.getByTestId('submit-ticket'));
    expect(screen.getByText('Choose a topic.')).toBeTruthy();
    expect(requestsTo(api, 'POST', '/support/tickets')).toHaveLength(0);

    await fireEvent.press(within(screen.getByTestId('ticket-category')).getByText('Technical problem'));
    await fireEvent.changeText(screen.getByTestId('ticket-subject'), 'Upload fails');
    await fireEvent.changeText(screen.getByTestId('ticket-message'), 'The upload button does nothing.');
    await fireEvent.press(screen.getByTestId('ticket-files-documents'));
    expect(await screen.findByText('error.pdf')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('submit-ticket'));

    await waitFor(() => expect(requestsTo(api, 'POST', '/support/tickets')).toHaveLength(1));
    expect(requestsTo(api, 'POST', '/support/tickets')[0].init?.body).toBeInstanceOf(FormData);
    expect(appended).toEqual(
      expect.arrayContaining([
        ['category', 'technical'],
        ['subject', 'Upload fails'],
        ['message', 'The upload button does nothing.'],
        ['files[]', { uri: 'file:///error.pdf', name: 'error.pdf', type: 'application/pdf' }],
      ]),
    );
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/support/tkt-1'));
  });

  it('shows the conversation, opens a file through the API and sends a reply', async () => {
    let current = detail();
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/support/options') return ok(OPTIONS);
      if (method === 'GET' && path === '/support/tickets/tkt-1') return ok(current);
      if (method === 'POST' && path === '/support/tickets/tkt-1/replies') {
        current = detail({ messages: [...current.messages, { uuid: 'msg-3', author: 'you', body: 'Chrome.', created_at: null, attachments: [] }] });
        return { status: 201, body: { success: true, data: current } };
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/support/tkt-1' });
    const thread = await screen.findByTestId('ticket-messages');
    expect(within(thread).getByText('Support team')).toBeTruthy();
    expect(within(thread).getByText('Which browser do you use?')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('attachment-att-1'));
    await waitFor(() => expect(FileSystem.File.downloadFileAsync).toHaveBeenCalled());
    expect(String(FileSystem.File.downloadFileAsync.mock.calls[0][0])).toMatch(/\/support\/attachments\/att-1$/);

    await fireEvent.changeText(screen.getByTestId('reply-message'), 'Chrome.');
    await fireEvent.press(screen.getByTestId('send-reply'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/support/tickets/tkt-1/replies')).toHaveLength(1));
    expect(await screen.findByText('Chrome.')).toBeTruthy();
  });

  it('reopens a resolved ticket and translates ticket_reopen_expired', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/support/options') return ok(OPTIONS);
      if (method === 'GET' && path === '/support/tickets/tkt-1')
        return ok(detail({ status: 'resolved', can_reply: false, can_reopen: true, reopen_until: '2026-12-18T05:00:00+00:00', can_rate: true }));
      if (method === 'POST' && path === '/support/tickets/tkt-1/reopen') return apiFailure(409, 'ticket_reopen_expired', 'Server wording');
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/support/tkt-1' });
    expect(await screen.findByTestId('ticket-finished')).toBeTruthy();
    expect(screen.queryByTestId('ticket-reply')).toBeNull();
    expect(screen.getByTestId('ticket-rate')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('reopen-ticket'));
    expect(await screen.findByText('The time to reopen this ticket has passed. Please create a new ticket.')).toBeTruthy();
    expect(screen.queryByText('Server wording')).toBeNull();
  });

  it('rates a resolved ticket once', async () => {
    const api = mockApiHandler(({ method, path, body }) => {
      if (method === 'GET' && path === '/support/options') return ok(OPTIONS);
      if (method === 'GET' && path === '/support/tickets/tkt-1') return ok(detail({ status: 'closed', can_reply: false, can_rate: true }));
      if (method === 'POST' && path === '/support/tickets/tkt-1/rating') {
        expect(body).toEqual({ score: 5, comment: 'Quick help' });
        return ok(detail({ status: 'closed', can_reply: false, can_rate: false, rating: { score: 5, comment: 'Quick help', rated_at: '2026-12-12T05:00:00+00:00' } }));
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/support/tkt-1' });
    expect(await screen.findByTestId('reopen-closed')).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId('rating-score')).getByText('5 – Excellent'));
    await fireEvent.changeText(screen.getByTestId('rating-comment'), 'Quick help');
    await fireEvent.press(screen.getByTestId('submit-rating'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/support/tickets/tkt-1/rating')).toHaveLength(1));
    expect(await screen.findByText('Your rating: 5 of 5')).toBeTruthy();
    expect(screen.queryByTestId('ticket-rate')).toBeNull();
  });

  it('is available to clients too, and support notifications open the ticket', async () => {
    mockApiHandler(({ method, path }) =>
      method === 'GET' && path === '/support/tickets' ? ok({ items: [], pagination: { page: 1, per_page: 15, total: 0, last_page: 1 }, options: OPTIONS }) : undefined,
    );
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'] })), { initialUrl: '/client/settings/support' });
    expect(await screen.findByText('No support tickets')).toBeTruthy();

    expect(notificationHref({ type: 'support_ticket', ticket: 'tkt-9' }, 'client')).toBe('/client/settings/support/tkt-9');
    expect(notificationHref({ type: 'support_ticket', ticket: 'tkt-9' }, 'advocate')).toBe('/advocate/settings/support/tkt-9');
    // Admin-side ticket notifications belong to the web console.
    expect(notificationHref({ type: 'admin_support_ticket', ticket: 'tkt-9' }, 'advocate')).toBeNull();
  });
});
