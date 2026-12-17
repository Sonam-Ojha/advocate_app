import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import DeleteAccount from '@/app/advocate/settings/delete-account';
import ClientDeleteAccount from '@/app/client/settings/delete-account';
import type { AuthUser } from '@/features/auth/types';
import { notificationHref } from '@/features/notifications/push';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, requestsTo, rootLayoutFor } from '@/test/utils';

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

describe('account deletion', () => {
  it('explains that nothing is erased, needs the confirmation, closes the account and signs out', async () => {
    const api = mockApiHandler(({ method, path, body }) => {
      if (method === 'POST' && path === '/account/deletion-request') {
        expect(body).toEqual({ reason: 'Retiring', confirm: true });
        return { status: 201, body: { success: true, data: { request: { uuid: 'del-1', reason: 'Retiring', requested_at: '2026-12-12T05:00:00+00:00' } } } };
      }
      return undefined;
    });
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'] })), { initialUrl: '/client/settings/delete-account' });
    const explainer = await screen.findByTestId('deletion-explainer');
    expect(within(explainer).getByText(/Your account is closed straight away/)).toBeTruthy();
    expect(within(explainer).getByText(/Your data is not erased/)).toBeTruthy();

    expect(screen.getByTestId('submit-deletion')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('deletion-reason'), 'Retiring');
    await fireEvent(screen.getByTestId('deletion-confirm'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('submit-deletion'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/account/deletion-request')).toHaveLength(1));
    await waitFor(() => expect(requestsTo(api, 'POST', '/auth/logout')).toHaveLength(1));
  });

  it('translates a refusal and opens no deletion notification link any more', async () => {
    mockApiHandler(({ method, path }) => (method === 'POST' && path === '/account/deletion-request' ? apiFailure(403, 'deletion_not_available', 'Server wording') : undefined));
    await renderRouter(routes(makeUser(['advocate'], { permissions: ['portal.advocate.access'] })), { initialUrl: '/advocate/settings/delete-account' });
    await fireEvent(await screen.findByTestId('deletion-confirm'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('submit-deletion'));
    expect(await screen.findByText('This account cannot request deletion here. Please contact support.')).toBeTruthy();
    expect(screen.queryByText('Server wording')).toBeNull();
    expect(notificationHref({ type: 'deletion_request', request: 'del-1' }, 'advocate')).toBeNull();
  });
});
