import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import Appeals from '@/app/advocate/settings/appeals';
import ClientAppeals from '@/app/client/settings/appeals';
import type { Appeal, Appealable } from '@/features/appeals/types';
import type { AuthUser } from '@/features/auth/types';
import { notificationHref } from '@/features/notifications/push';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, requestsTo, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const page = <T,>(items: T[]) => ok({ items, pagination: { page: 1, per_page: 15, total: items.length, last_page: 1 } });

const appealable: Appealable = {
  restrictions: [{ uuid: 'res-1', kind: 'community', reason: 'Repeated off-topic posts', starts_at: null, ends_at: null, open_appeal: null }],
  removals: [{ uuid: 'act-1', content_type: 'post', content: 'post-1', title: 'Bail practice tips', reason: 'Shared a phone number', removed_at: '2026-12-09T05:00:00+00:00', open_appeal: 'apl-0' }],
};

function appeal(overrides: Partial<Appeal> = {}): Appeal {
  return {
    uuid: 'apl-1',
    status: 'pending',
    subject_type: 'restriction',
    subject: 'res-1',
    restriction_kind: 'community',
    content_type: null,
    statement: 'The posts were on topic for the criminal law category.',
    decision_reason: null,
    decided_at: null,
    withdrawn_at: null,
    created_at: '2026-12-11T05:00:00+00:00',
    ...overrides,
  };
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/appeals': Appeals,
    'client/settings/_layout': SectionStack,
    'client/settings/appeals': ClientAppeals,
  };
}

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });
afterEach(() => jest.restoreAllMocks());

describe('moderation appeals', () => {
  it('lists what can be appealed and sends an appeal', async () => {
    let mine: Appeal[] = [];
    const api = mockApiHandler(({ method, path, body }) => {
      if (method === 'GET' && path === '/appeals/appealable') return ok(appealable);
      if (method === 'GET' && path === '/appeals') return page(mine);
      if (method === 'POST' && path === '/appeals') {
        expect(body).toEqual({ subject_type: 'restriction', subject: 'res-1', statement: 'The posts were on topic for the criminal law category.' });
        mine = [appeal()];
        return { status: 201, body: { success: true, data: mine[0] } };
      }
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/appeals' });
    const restriction = await screen.findByTestId('appealable-res-1');
    expect(within(restriction).getByText('Community restriction')).toBeTruthy();
    expect(within(restriction).getByText('Repeated off-topic posts')).toBeTruthy();
    // The removal already has an appeal waiting: no second one.
    const removal = screen.getByTestId('appealable-act-1');
    expect(within(removal).getByText('Removed post: Bail practice tips')).toBeTruthy();
    expect(within(removal).getByText('Waiting for review')).toBeTruthy();
    expect(screen.queryByTestId('appeal-start-act-1')).toBeNull();
    expect(screen.getByText('You have not sent any appeals.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('appeal-start-res-1'));
    await fireEvent.changeText(screen.getByTestId('appeal-statement-res-1'), 'Too short');
    expect(screen.getByTestId('appeal-send-res-1')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('appeal-statement-res-1'), 'The posts were on topic for the criminal law category.');
    await fireEvent.press(screen.getByTestId('appeal-send-res-1'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/appeals')).toHaveLength(1));
    expect(await screen.findByTestId('appeal-apl-1')).toBeTruthy();
  });

  it('translates appeal_duplicate', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/appeals/appealable') return ok(appealable);
      if (method === 'GET' && path === '/appeals') return page([]);
      if (method === 'POST' && path === '/appeals') return apiFailure(409, 'appeal_duplicate', 'Server wording');
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/appeals' });
    await fireEvent.press(await screen.findByTestId('appeal-start-res-1'));
    await fireEvent.changeText(screen.getByTestId('appeal-statement-res-1'), 'Please look at this decision again.');
    await fireEvent.press(screen.getByTestId('appeal-send-res-1'));
    expect(await screen.findByText('An appeal about this decision is already waiting for a moderator.')).toBeTruthy();
    expect(screen.queryByText('Server wording')).toBeNull();
  });

  it('shows decisions and withdraws a pending appeal (clients too)', async () => {
    let mine = [appeal(), appeal({ uuid: 'apl-2', status: 'upheld', decision_reason: 'The post contained a phone number.', subject_type: 'action', restriction_kind: null, content_type: 'post' })];
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/appeals/appealable') return ok({ restrictions: [], removals: [] });
      if (method === 'GET' && path === '/appeals') return page(mine);
      if (method === 'POST' && path === '/appeals/apl-1/withdraw') {
        mine = [appeal({ status: 'withdrawn' }), mine[1]];
        return ok(mine[0]);
      }
      return undefined;
    });
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'] })), { initialUrl: '/client/settings/appeals' });
    expect(await screen.findByText('Nothing to appeal')).toBeTruthy();
    const decided = await screen.findByTestId('appeal-apl-2');
    expect(within(decided).getByText('Decision kept')).toBeTruthy();
    expect(within(decided).getByText('The post contained a phone number.')).toBeTruthy();

    const pending = screen.getByTestId('appeal-apl-1');
    await fireEvent.press(within(pending).getByText('Withdraw'));
    await fireEvent.press(within(pending).getByTestId('confirm-action'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/appeals/apl-1/withdraw')).toHaveLength(1));
    expect(await within(screen.getByTestId('appeal-apl-1')).findByText('Withdrawn')).toBeTruthy();
    expect(notificationHref({ type: 'appeal', appeal: 'apl-1' }, 'client')).toBe('/client/settings/appeals');
  });
});
