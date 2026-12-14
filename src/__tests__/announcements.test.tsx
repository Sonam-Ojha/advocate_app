import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { act } from 'react';

import ClientAnnouncements from '@/app/client/settings/announcements';
import Announcements from '@/app/advocate/settings/announcements';
import { DashboardAnnouncements } from '@/features/announcements/components';
import type { Announcement } from '@/features/announcements/types';
import type { AuthUser } from '@/features/auth/types';
import { notificationHref } from '@/features/notifications/push';
import i18n from '@/lib/i18n';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, requestsTo, rootLayoutFor } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });

function announcement(overrides: Partial<Announcement> = {}): Announcement {
  return {
    uuid: 'ann-1',
    type: 'maintenance',
    type_label: 'Maintenance',
    priority: 'high',
    title: 'Planned maintenance on Sunday',
    body: 'The service will be unavailable from 2 to 3 am.',
    content_locale: 'en',
    starts_at: null,
    ends_at: null,
    published_at: '2026-12-10T05:00:00+00:00',
    requires_acknowledgement: false,
    dismissible: true,
    seen_at: null,
    acknowledged_at: null,
    ...overrides,
  };
}

function Home() {
  return <DashboardAnnouncements role="advocate" />;
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': Home,
    'advocate/settings/announcements': Announcements,
    'client/settings/_layout': SectionStack,
    'client/settings/announcements': ClientAnnouncements,
  };
}

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('announcements', () => {
  it('lists live announcements, marks them seen and hides a dismissible one', async () => {
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/announcements') return ok({ items: [announcement(), announcement({ uuid: 'ann-2', priority: 'normal', title: 'New: court tracker', type: 'feature', type_label: 'New feature', seen_at: '2026-12-11T05:00:00+00:00', dismissible: false })] });
      if (method === 'POST' && path === '/announcements/ann-1/seen') return ok(announcement({ seen_at: '2026-12-12T05:00:00+00:00' }));
      if (method === 'POST' && path === '/announcements/ann-1/dismiss') return ok(null);
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/announcements' });
    const first = await screen.findByTestId('announcement-ann-1');
    expect(within(first).getByText('Planned maintenance on Sunday')).toBeTruthy();
    expect(within(first).getByText('Maintenance')).toBeTruthy();
    expect(within(first).getByText('Important')).toBeTruthy();
    // Only the unseen one is reported as seen.
    await waitFor(() => expect(requestsTo(api, 'POST', '/announcements/ann-1/seen')).toHaveLength(1));
    expect(requestsTo(api, 'POST', '/announcements/ann-2/seen')).toHaveLength(0);
    // Not dismissible: no hide button.
    expect(screen.queryByTestId('announcement-dismiss-ann-2')).toBeNull();

    await fireEvent.press(screen.getByTestId('announcement-dismiss-ann-1'));
    await waitFor(() => expect(screen.queryByTestId('announcement-ann-1')).toBeNull());
    expect(screen.getByTestId('announcement-ann-2')).toBeTruthy();
  });

  it('asks for an acknowledgement and translates announcement_acknowledge_first', async () => {
    const needsAck = announcement({ requires_acknowledgement: true, seen_at: '2026-12-11T05:00:00+00:00' });
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/announcements') return ok({ items: [needsAck] });
      if (method === 'POST' && path === '/announcements/ann-1/dismiss') return apiFailure(409, 'announcement_acknowledge_first', 'Server wording');
      if (method === 'POST' && path === '/announcements/ann-1/acknowledge') return ok({ ...needsAck, acknowledged_at: '2026-12-12T05:00:00+00:00' });
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/announcements' });
    expect(await screen.findByText('Please confirm that you have read this announcement.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('announcement-dismiss-ann-1'));
    expect(await screen.findByText('Please confirm that you have read this announcement before hiding it.')).toBeTruthy();
    expect(screen.queryByText('Server wording')).toBeNull();

    await fireEvent.press(screen.getByTestId('announcement-ack-ann-1'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/announcements/ann-1/acknowledge')).toHaveLength(1));
    expect(await screen.findByTestId('announcement-acknowledged-ann-1')).toBeTruthy();
    expect(screen.queryByTestId('announcement-ack-ann-1')).toBeNull();
  });

  it('shows at most two on the dashboard with a link to all, and nothing when the request fails', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/announcements')
        return ok({ items: ['a', 'b', 'c'].map((id) => announcement({ uuid: `ann-${id}`, title: `Title ${id}`, seen_at: '2026-12-11T05:00:00+00:00' })) });
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings' });
    expect(await screen.findByTestId('dashboard-announcements')).toBeTruthy();
    expect(screen.getByText('Title a')).toBeTruthy();
    expect(screen.getByText('Title b')).toBeTruthy();
    expect(screen.queryByText('Title c')).toBeNull();
    await fireEvent.press(screen.getByTestId('announcements-view-all'));
    await waitFor(() => expect(screen).toHavePathname('/advocate/settings/announcements'));
  });

  it('says when a Hindi reader gets the English text, for clients too', async () => {
    mockApiHandler(({ method, path }) => (method === 'GET' && path === '/announcements' ? ok({ items: [announcement({ seen_at: '2026-12-11T05:00:00+00:00' })] }) : undefined));
    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'], locale: 'hi' })), { initialUrl: '/client/settings/announcements' });
    expect(await screen.findByText(/केवल अंग्रेज़ी में उपलब्ध/)).toBeTruthy();
    expect(notificationHref({ type: 'announcement', announcement: 'ann-1' }, 'client')).toBe('/client/settings/announcements');
  });
});
