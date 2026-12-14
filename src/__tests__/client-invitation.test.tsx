import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import AuthLayout from '@/app/(auth)/_layout';
import RegisterScreen from '@/app/(auth)/register';
import ClientInvitation from '@/app/client/settings/invitation';
import { invitationTokenFrom } from '@/features/auth/invitation';
import type { AuthUser, TokenSession } from '@/features/auth/types';
import { accountLinks } from '@/features/shell/AccountLinks';
import { SectionStack } from '@/navigation/SectionStack';
import i18n from '@/lib/i18n';
import { apiFailure, makeUser, mockApiHandler, requestsTo, rootLayoutFor } from '@/test/utils';

/**
 * Phase 18 (#186, #196): an invited client registers in the app; an invitation matched by email waits for the verified address and
 * is accepted on "Accept an invitation" (More), which also lets an existing client paste a link.
 */
const TOKEN = 'Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56Qr78St90Uv12Wx34';
const preview = { status: 'pending', client_name: 'Asha Rao', advocate_name: 'Ravi Verma', practice_name: null, phone_hint: null, email_hint: 'a•••@example.test', expires_at: '2026-12-20T10:00:00+00:00' };
const ok = (data: unknown) => ({ body: { success: true, data } });

function routes(user: AuthUser | null) {
  return {
    _layout: rootLayoutFor(user),
    '(auth)/_layout': AuthLayout,
    '(auth)/register': RegisterScreen,
    'client/settings/_layout': SectionStack,
    'client/settings/invitation': ClientInvitation,
  };
}

const client = (overrides: Partial<AuthUser> = {}) => makeUser(['client'], { email: 'asha@example.test', email_verified_at: null, ...overrides });

describe('accepting an invitation in the app', () => {
  it('sends a new client whose invitation matched by email to the verification step after registering', async () => {
    const session: TokenSession = { user: client(), token: '1|lw_testtoken', token_type: 'Bearer', expires_at: null, invitation: { accepted: false, requires: 'email_verification' } };
    const fetchMock = mockApiHandler(({ method, path }) => {
      if (method === 'POST' && path === '/auth/register/email') return { status: 201, ...ok(session) };
      if (method === 'GET' && path === `/invitations/${TOKEN}`) return ok(preview);
      return undefined;
    });
    await renderRouter(routes(null), { initialUrl: `/register?invitation=${TOKEN}` });

    expect(await screen.findByRole('radio', { name: 'A client', checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Email' }));
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Rao');
    await fireEvent.changeText(screen.getByLabelText('Email address'), 'asha@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'long-enough-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'long-enough-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(screen).toHavePathname('/client/settings/invitation'));
    expect(screen).toHaveSearchParams({ token: TOKEN, verify: 'email' });
    expect(await screen.findByTestId('invitation-verify-email')).toBeTruthy();
    expect(screen.getByTestId('email-verification')).toBeTruthy();
    expect(screen.getByTestId('invitation-accept')).toBeDisabled();
    expect(requestsTo(fetchMock, 'POST', `/invitations/${TOKEN}/accept`)).toHaveLength(0);
  });

  it('lets a verified client paste a link and accept', async () => {
    const fetchMock = mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === `/invitations/${TOKEN}`) return ok(preview);
      if (method === 'POST' && path === `/invitations/${TOKEN}/accept`) return ok({ client_name: 'Asha Rao', cases_count: 2 });
      return undefined;
    });
    await renderRouter(routes(client({ email_verified_at: '2026-12-13T10:00:00+00:00' })), { initialUrl: '/client/settings/invitation' });

    const field = await screen.findByTestId('invitation-link-field');
    await fireEvent.changeText(field, 'hello');
    expect(await screen.findByText(/does not look like an invitation link/)).toBeTruthy();
    expect(screen.getByTestId('invitation-accept')).toBeDisabled();

    await fireEvent.changeText(field, `https://example.test/invite/${TOKEN}`);
    expect(await screen.findByText('Ravi Verma invited Asha Rao to follow their cases.')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('invitation-accept')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('invitation-accept'));
    expect(await screen.findByText('2 cases are now in your account.')).toBeTruthy();
    expect(requestsTo(fetchMock, 'POST', `/invitations/${TOKEN}/accept`)).toHaveLength(1);
  });

  it('shows the verification step when the server refuses an unverified email', async () => {
    mockApiHandler(({ method, path }) => {
      if (method === 'GET' && path === `/invitations/${TOKEN}`) return ok(preview);
      if (method === 'POST' && path === `/invitations/${TOKEN}/accept`) return apiFailure(403, 'invitation_email_unverified', 'Verify first');
      return undefined;
    });
    await renderRouter(routes(client()), { initialUrl: `/client/settings/invitation?token=${TOKEN}` });

    await waitFor(() => expect(screen.getByTestId('invitation-accept')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('invitation-accept'));
    expect(await screen.findByTestId('invitation-verify-email')).toBeTruthy();
    expect(screen.queryByText('Verify first')).toBeNull();
    expect(screen.getByTestId('invitation-accept')).toBeDisabled();
  });

  it('explains a used link and offers the screen to clients only', async () => {
    mockApiHandler(({ method, path }) => (method === 'GET' && path === `/invitations/${TOKEN}` ? ok({ ...preview, status: 'accepted' }) : undefined));
    await renderRouter(routes(client()), { initialUrl: `/client/settings/invitation?token=${TOKEN}` });
    expect(await screen.findByTestId('invitation-state')).toBeTruthy();
    expect(screen.getByText('This invitation has already been accepted.')).toBeTruthy();
    expect(screen.getByTestId('invitation-accept')).toBeDisabled();

    const t = i18n.t.bind(i18n);
    expect(accountLinks('client', t).find((link) => link.key === 'invitation')?.href).toBe('/client/settings/invitation');
    expect(accountLinks('advocate', t).map((link) => link.key)).not.toContain('invitation');
  });
});

// Moved from the website (KNOWN_ISSUES #190: the website has no client portal, so the app owns this helper).
describe('invitation links', () => {
  it('reads the invitation token from a link or a bare token', () => {
    const token = 'Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op56Qr78St90Uv12Wx34';
    expect(invitationTokenFrom(`https://example.test/invite/${token}`)).toBe(token);
    expect(invitationTokenFrom(` https://example.test/client/invitations/${token}?x=1 `)).toBe(token);
    expect(invitationTokenFrom(token)).toBe(token);
    expect(invitationTokenFrom('short')).toBeNull();
    expect(invitationTokenFrom('https://example.test/invite/abc')).toBeNull();
    expect(invitationTokenFrom(`<script>${token}`)).toBeNull();
    expect(invitationTokenFrom(null)).toBeNull();
  });
});
