import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import DeleteAccount from '@/app/advocate/settings/delete-account';
import ClientDeleteAccount from '@/app/client/settings/delete-account';
import type { DeletionRequest } from '@/features/account/deletion';
import type { AuthUser } from '@/features/auth/types';
import { notificationHref } from '@/features/notifications/push';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, requestsTo, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });

function deletion(overrides: Partial<DeletionRequest> = {}): DeletionRequest {
  return { uuid: 'del-1', status: 'pending', reason: 'Retiring', response: null, requested_at: '2026-12-12T05:00:00+00:00', decided_at: null, cancelled_at: null, erases_data: false, ...overrides };
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/delete-account': DeleteAccount,
    'client/settings/_layout': SectionStack,
    'client/settings/delete-account': ClientDeleteAccount,
  };
}

afterEach(() => jest.restoreAllMocks());

describe('account deletion request', () => {
  it('explains deactivation without erasure, needs the confirmation and sends the request', async () => {
    let latest: DeletionRequest | null = null;
    const api = mockApiHandler(({ method, path, body }) => {
      if (method === 'GET' && path === '/account/deletion-request') return ok({ request: latest });
      if (method === 'POST' && path === '/account/deletion-request') {
        expect(body).toEqual({ reason: 'Retiring', confirm: true });
        latest = deletion();
        return { status: 201, body: { success: true, data: { request: latest } } };
      }
      if (method === 'POST' && path === '/account/deletion-request/cancel') {
        latest = deletion({ status: 'cancelled', cancelled_at: '2026-12-12T06:00:00+00:00' });
        return ok({ request: latest });
      }
      return undefined;
    });
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'] })), { initialUrl: '/client/settings/delete-account' });
    const explainer = await screen.findByTestId('deletion-explainer');
    expect(within(explainer).getByText(/your account is deactivated/)).toBeTruthy();
    expect(within(explainer).getByText(/Your data is not erased automatically/)).toBeTruthy();

    expect(await screen.findByTestId('submit-deletion')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('deletion-reason'), 'Retiring');
    await fireEvent(screen.getByTestId('deletion-confirm'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('submit-deletion'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/account/deletion-request')).toHaveLength(1));
    expect(await screen.findByTestId('deletion-status')).toHaveTextContent('Under review');
    expect(screen.queryByTestId('deletion-form')).toBeNull();

    await fireEvent.press(screen.getByText('Cancel request'));
    await fireEvent.press(screen.getByTestId('confirm-action'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/account/deletion-request/cancel')).toHaveLength(1));
    expect(await screen.findByTestId('deletion-form')).toBeTruthy();
    expect(screen.getByTestId('deletion-status')).toHaveTextContent('Cancelled');
  });

  it('translates deletion_pending and shows the team answer of a declined request', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/deletion-request') return ok({ request: deletion({ status: 'declined', response: 'Your chamber still lists you as its owner.' }) });
      if (method === 'POST' && path === '/account/deletion-request') return apiFailure(409, 'deletion_pending', 'Server wording');
      return undefined;
    });
    await renderRouter(routes(makeUser(['advocate'], { permissions: ['portal.advocate.access'] })), { initialUrl: '/advocate/settings/delete-account' });
    expect(await screen.findByText('Your chamber still lists you as its owner.')).toBeTruthy();
    await fireEvent(screen.getByTestId('deletion-confirm'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('submit-deletion'));
    expect(await screen.findByText('You already have a deletion request under review.')).toBeTruthy();
    expect(screen.queryByText('Server wording')).toBeNull();
    expect(notificationHref({ type: 'deletion_request', request: 'del-1' }, 'advocate')).toBe('/advocate/settings/delete-account');
  });
});
