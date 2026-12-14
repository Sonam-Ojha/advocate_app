import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import ClientMore from '@/app/client/settings/index';
import Verification from '@/app/advocate/settings/verification';
import type { AuthUser } from '@/features/auth/types';
import { notificationHref } from '@/features/notifications/push';
import { accountLinks } from '@/features/shell/AccountLinks';
import type { VerificationRequest, VerificationState } from '@/features/verification/types';
import i18n from '@/lib/i18n';
import { SectionStack } from '@/navigation/SectionStack';
import { apiFailure, makeUser, mockApiHandler, recordFormData, requestsTo, rootLayoutFor } from '@/test/utils';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));

const DocumentPicker = jest.requireMock('expo-document-picker') as { getDocumentAsync: jest.Mock };
const ok = <T,>(data: T) => ({ body: { success: true, data } });

function request(overrides: Partial<VerificationRequest> = {}): VerificationRequest {
  return {
    uuid: 'ver-1',
    method: 'manual',
    status: 'submitted',
    bar_council: 'Bar Council of Delhi',
    enrollment_number: 'D/1234/2015',
    enrollment_date: '2015-07-01',
    name_on_roll: 'Asha Verma',
    note: null,
    info_request: null,
    info_requested_at: null,
    decision_reason: null,
    decided_at: null,
    cancelled_at: null,
    reverification: null,
    submitted_at: '2026-12-10T05:00:00+00:00',
    documents: [{ uuid: 'doc-1', kind: 'enrollment_certificate', original_name: 'certificate.pdf', mime_type: 'application/pdf', size_bytes: 1000, uploaded_at: null }],
    ...overrides,
  };
}

function state(overrides: Partial<VerificationState> = {}): VerificationState {
  return {
    method: 'manual',
    status: 'unverified',
    profile: { enrollment_number: 'D/1234/2015', bar_council: 'Bar Council of Delhi' },
    current: null,
    can_submit: true,
    history: [],
    limits: { max_documents: 5, max_file_mb: 10, types: ['pdf', 'jpg', 'png'] },
    document_kinds: ['enrollment_certificate', 'bar_id_card', 'practice_certificate', 'other'],
    ...overrides,
  };
}

function routes(user: AuthUser) {
  return {
    _layout: rootLayoutFor(user),
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/verification': Verification,
    'client/settings/_layout': SectionStack,
    'client/settings/index': ClientMore,
  };
}

const advocate = () => makeUser(['advocate'], { permissions: ['portal.advocate.access'] });

let appended: [string, unknown][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  appended = recordFormData();
});
afterEach(() => jest.restoreAllMocks());

describe('advocate verification', () => {
  it('says verification is manual and sends details with typed documents (multipart)', async () => {
    DocumentPicker.getDocumentAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///id.jpg', name: 'id.jpg', mimeType: 'image/jpeg', size: 4000 }] });
    const after = state({ status: 'pending', can_submit: false, current: request(), history: [request()] });
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(state());
      if (method === 'POST' && path === '/account/verification') return { status: 201, body: { success: true, data: after } };
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/verification' });
    const manual = await screen.findByTestId('verification-manual');
    expect(within(manual).getByText(/checks your enrolment documents by hand/)).toBeTruthy();
    expect(within(manual).getByText(/Nothing is checked automatically with the Bar Council/)).toBeTruthy();
    expect(await screen.findByTestId('verification-state')).toHaveTextContent('Not verified');

    // Roll details are prefilled from the profile; a document is required.
    expect(screen.getByTestId('verification-enrollment').props.value).toBe('D/1234/2015');
    await fireEvent.press(screen.getByTestId('submit-verification'));
    expect(screen.getByText('Add at least one document.')).toBeTruthy();
    expect(requestsTo(api, 'POST', '/account/verification')).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId('verification-name'), 'Asha Verma');
    await fireEvent.press(screen.getByTestId('verification-files-documents'));
    await fireEvent.press(within(await screen.findByTestId('verification-kind-0')).getByText('Bar Council ID card'));
    await fireEvent.press(screen.getByTestId('submit-verification'));

    await waitFor(() => expect(requestsTo(api, 'POST', '/account/verification')).toHaveLength(1));
    expect(appended).toEqual(
      expect.arrayContaining([
        ['bar_council', 'Bar Council of Delhi'],
        ['enrollment_number', 'D/1234/2015'],
        ['name_on_roll', 'Asha Verma'],
        ['documents[0][file]', { uri: 'file:///id.jpg', name: 'id.jpg', type: 'image/jpeg' }],
        ['documents[0][kind]', 'bar_id_card'],
      ]),
    );
    expect(await screen.findByTestId('verification-current')).toBeTruthy();
    expect(screen.getByTestId('verification-state')).toHaveTextContent('Under review');
    expect(screen.queryByTestId('verification-submit')).toBeNull();
  });

  it('shows what the reviewer asked for and adds documents', async () => {
    const asked = state({ status: 'pending', can_submit: false, current: request({ status: 'needs_info', info_request: 'Please add the ID card (both sides).' }) });
    DocumentPicker.getDocumentAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///back.pdf', name: 'back.pdf', mimeType: 'application/pdf', size: 4000 }] });
    const api = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(asked);
      if (method === 'POST' && path === '/account/verification/documents') return ok(state({ status: 'pending', can_submit: false, current: request() }));
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/verification' });
    expect(await screen.findByText('Please add the ID card (both sides).')).toBeTruthy();
    expect(screen.getByTestId('verification-request-status')).toHaveTextContent('More documents needed');
    await fireEvent.press(within(screen.getByTestId('verification-add')).getByTestId('verification-files-documents'));
    await fireEvent.press(await screen.findByTestId('submit-verification-documents'));
    await waitFor(() => expect(requestsTo(api, 'POST', '/account/verification/documents')).toHaveLength(1));
    expect(appended).toEqual(expect.arrayContaining([['documents[0][kind]', 'enrollment_certificate']]));
    await waitFor(() => expect(screen.queryByTestId('verification-add')).toBeNull());
  });

  it('translates verification_open', async () => {
    DocumentPicker.getDocumentAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///c.pdf', name: 'c.pdf', mimeType: 'application/pdf', size: 1 }] });
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === '/account/verification') return ok(state());
      if (method === 'POST' && path === '/account/verification') return apiFailure(409, 'verification_open', 'Server wording');
      return undefined;
    });
    await renderRouter(routes(advocate()), { initialUrl: '/advocate/settings/verification' });
    await screen.findByTestId('verification-submit');
    await fireEvent.changeText(screen.getByTestId('verification-name'), 'Asha Verma');
    await fireEvent.press(screen.getByTestId('verification-files-documents'));
    await screen.findByTestId('verification-upload-0');
    await fireEvent.press(screen.getByTestId('submit-verification'));
    expect(await screen.findByText('You already have a verification request under review.')).toBeTruthy();
    expect(screen.queryByText('Server wording')).toBeNull();
  });

  it('is for advocates only: clients get no verification link and verification notifications open nothing for them', async () => {
    const t = (key: string) => i18n.t(key);
    expect(accountLinks('advocate', t).map((link) => link.key)).toEqual(['announcements', 'support', 'feedback', 'feature-board', 'invite', 'verification', 'appeals', 'delete-account']);
    expect(accountLinks('client', t).map((link) => link.key)).toEqual(['announcements', 'support', 'feedback', 'feature-board', 'invite', 'invitation', 'appeals', 'delete-account']);
    expect(notificationHref({ type: 'verification', request: 'ver-1' }, 'advocate')).toBe('/advocate/settings/verification');
    expect(notificationHref({ type: 'verification', request: 'ver-1' }, 'client')).toBeNull();

    mockApiHandler(() => undefined);
    await renderRouter(routes(makeUser(['client'], { permissions: ['portal.client.access'] })), { initialUrl: '/client/settings' });
    const links = await screen.findByTestId('account-links');
    expect(within(links).getByText('Support')).toBeTruthy();
    expect(screen.queryByTestId('account-link-verification')).toBeNull();
  });
});
