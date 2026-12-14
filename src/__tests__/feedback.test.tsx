import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import FeedbackDetail from '@/app/advocate/settings/feedback/[uuid]';
import FeedbackList from '@/app/advocate/settings/feedback/index';
import FeedbackNew from '@/app/advocate/settings/feedback/new';
import ClientFeedbackList from '@/app/client/settings/feedback/index';
import type { AuthUser } from '@/features/auth/types';
import type { FeedbackItem } from '@/features/feedback/types';
import { notificationHref } from '@/features/notifications/push';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, requestsTo, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const list = (items: FeedbackItem[]) => ok({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 }, options: { types: [], categories: [], statuses: [] } });

function item(overrides: Partial<FeedbackItem> = {}): FeedbackItem {
  return {
    uuid: 'fb-1',
    type: 'feature_request',
    category: 'hearings',
    title: 'Weekly hearing summary',
    description: 'Send me a summary every Monday.',
    status: 'planned',
    is_duplicate: false,
    admin_response: null,
    responded_at: null,
    status_changed_at: null,
    created_at: '2026-12-10T05:00:00+00:00',
    updated_at: null,
    ...overrides,
  };
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/feedback/index': FeedbackList,
    'advocate/settings/feedback/new': FeedbackNew,
    'advocate/settings/feedback/[uuid]': FeedbackDetail,
    'client/settings/_layout': SectionStack,
    'client/settings/feedback/index': ClientFeedbackList,
  };
}

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });
afterEach(() => jest.restoreAllMocks());

describe('feedback', () => {
  it('lists my feedback with status and whether the team answered', async () => {
    mockApiHandler(({ method, path }) => (method === 'GET' && path === '/feedback' ? list([item({ admin_response: 'We are working on it.' })]) : undefined));
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/feedback' });
    const row = await screen.findByTestId('feedback-row-fb-1');
    expect(within(row).getByText('Weekly hearing summary')).toBeTruthy();
    expect(within(row).getByText('Feature request · Hearings and tasks')).toBeTruthy();
    expect(within(row).getByText('Planned')).toBeTruthy();
    expect(within(row).getByText(/The team replied/)).toBeTruthy();
  });

  it('sends feedback and opens it; the answer and a merged duplicate are shown', async () => {
    const created = item({ status: 'new' });
    const api = mockApiHandler(({ method, path, body }) => {
      if (method === 'POST' && path === '/feedback') {
        expect(body).toEqual({ type: 'bug', category: 'documents', title: 'Upload stops', description: 'Large PDFs stop at 90%.' });
        return { status: 201, body: { success: true, data: created } };
      }
      if (method === 'GET' && path === '/feedback/fb-1') return ok({ ...created, is_duplicate: true, admin_response: 'Fixed in the next release.' });
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/feedback/new' });
    await screen.findByTestId('feedback-form-screen');
    await fireEvent.press(screen.getByTestId('submit-feedback'));
    expect(screen.getByText('Enter a title of at least 3 characters.')).toBeTruthy();
    expect(requestsTo(api, 'POST', '/feedback')).toHaveLength(0);

    await fireEvent.press(within(screen.getByTestId('feedback-type')).getByText('Something is not working'));
    await fireEvent.press(within(screen.getByTestId('feedback-category')).getByText('Documents'));
    await fireEvent.changeText(screen.getByTestId('feedback-title'), 'Upload stops');
    await fireEvent.changeText(screen.getByTestId('feedback-description'), 'Large PDFs stop at 90%.');
    await fireEvent.press(screen.getByTestId('submit-feedback'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/feedback/fb-1'));
    expect(await screen.findByText('Fixed in the next release.')).toBeTruthy();
    expect(screen.getByTestId('feedback-duplicate')).toBeTruthy();
  });

  it('shows validation messages from the server next to the fields', async () => {
    mockApiHandler(({ method, path }) =>
      method === 'POST' && path === '/feedback' ? apiFailure(422, 'validation_failed', 'The given data was invalid.', { title: ['The title is too long.'] }) : undefined,
    );
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/feedback/new' });
    await screen.findByTestId('feedback-form-screen');
    await fireEvent.changeText(screen.getByTestId('feedback-title'), 'Valid title');
    await fireEvent.changeText(screen.getByTestId('feedback-description'), 'Some details');
    await fireEvent.press(screen.getByTestId('submit-feedback'));
    expect(await screen.findByText('The title is too long.')).toBeTruthy();
    expect(screen.queryByTestId('feedback-error')).toBeNull();
  });

  it('works for clients and feedback notifications open the item', async () => {
    mockApiHandler(({ method, path }) => (method === 'GET' && path === '/feedback' ? list([]) : undefined));
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'] })), { initialUrl: '/client/settings/feedback' });
    expect(await screen.findByText('No feedback sent yet')).toBeTruthy();
    expect(notificationHref({ type: 'feedback', feedback: 'fb-1' }, 'client')).toBe('/client/settings/feedback/fb-1');
    expect(notificationHref({ type: 'feedback' }, 'advocate')).toBe('/advocate/settings/feedback');
  });
});
