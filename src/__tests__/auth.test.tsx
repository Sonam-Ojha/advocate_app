import { QueryClient } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { Text } from 'react-native';

import AuthLayout from '@/app/(auth)/_layout';
import ForgotPasswordScreen from '@/app/(auth)/forgot-password';
import RegisterScreen from '@/app/(auth)/register';
import SignInScreen from '@/app/(auth)/sign-in';
import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateSettingsScreen from '@/app/advocate/settings';
import ClientLayout from '@/app/client/_layout';
import ClientSettingsScreen from '@/app/client/settings';
import { SectionStack } from '@/navigation/SectionStack';
import AdvocateSignInSettings from '@/app/advocate/settings/sign-in';
import ClientDisplaySettings from '@/app/client/settings/display';
import Index from '@/app/index';
import type { AuthUser, TokenSession } from '@/features/auth/types';
import { setAuthToken } from '@/lib/api/client';
import { loadSession, saveSession, TOKEN_STORAGE_KEY } from '@/lib/auth/tokenStorage';
import { AppProviders } from '@/providers/AppProviders';
import { makeUser, mockApi, requestBody, rootLayoutFor, testQueryClient } from '@/test/utils';

const ok = <T,>(data: T) => ({ body: { success: true, data } });
const tokenSession = (user: AuthUser): TokenSession => ({
  user,
  token: '1|lw_testtoken',
  token_type: 'Bearer',
  expires_at: '2099-01-01T00:00:00+00:00',
});

function routes(root: () => React.JSX.Element) {
  return {
    _layout: root,
    index: Index,
    '(auth)/_layout': AuthLayout,
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    '(auth)/sign-in': SignInScreen,
    '(auth)/register': RegisterScreen,
    '(auth)/forgot-password': ForgotPasswordScreen,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': () => <Text>advocate-home</Text>,
    'advocate/settings/_layout': SectionStack,
    'advocate/settings/index': AdvocateSettingsScreen,
    'advocate/settings/sign-in': AdvocateSignInSettings,
    'client/_layout': ClientLayout,
    'client/index': () => <Text>client-home</Text>,
    'client/settings/_layout': SectionStack,
    'client/settings/index': ClientSettingsScreen,
    'client/settings/display': ClientDisplaySettings,
  };
}

/** Root layout that restores the session from secure storage (no injected user). */
function restoringRoot(client: QueryClient = testQueryClient()) {
  return function RestoringRoot() {
    return (
      <AppProviders queryClient={client}>
        <Slot />
      </AppProviders>
    );
  };
}

afterEach(() => setAuthToken(null));

describe('mobile sign-in', () => {
  it('signs in with mobile OTP, stores the token securely and opens the role area', async () => {
    const fetchMock = mockApi({
      'POST /auth/otp/send': ok({ phone: '+919812345678', expires_in: 600, resend_in: 60, test_code: '482913' }),
      'POST /auth/otp/login': ok(tokenSession(makeUser(['client']))),
    });
    await renderRouter(routes(rootLayoutFor(null)), { initialUrl: '/sign-in' });

    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '98123 45678');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

    expect(await screen.findByText(/No SMS is sent\. Your code is: 482913/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('otp-code'), '482913');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify and sign in' }));

    await waitFor(() => expect(screen).toHavePathname('/client'));
    expect(requestBody(fetchMock, '/auth/otp/login')).toMatchObject({ phone: '+919812345678', code: '482913' });
    expect(typeof requestBody(fetchMock, '/auth/otp/login').device_name).toBe('string');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(TOKEN_STORAGE_KEY, expect.stringContaining('1|lw_testtoken'), expect.anything());
  });

  it('signs in with the mobile number only: no email and password option', async () => {
    await renderRouter(routes(rootLayoutFor(null)), { initialUrl: '/sign-in' });

    expect(screen.getByLabelText('Mobile number')).toBeTruthy();
    // Invited clients sign in here too: no link to paste.
    expect(screen.getByTestId('client-sign-in-hint')).toHaveTextContent('Invited by your advocate? Sign in with the mobile number they invited. No link needed.');
    expect(screen.queryByRole('radio', { name: 'Email' })).toBeNull();
    expect(screen.queryByLabelText('Email address')).toBeNull();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });

  it('shows the server error next to the field', async () => {
    mockApi({
      'POST /auth/otp/send': {
        status: 422,
        body: { success: false, message: 'Invalid', code: 'validation_failed', errors: { phone: ['The mobile number format is invalid.'] } },
      },
    });
    await renderRouter(routes(rootLayoutFor(null)), { initialUrl: '/sign-in' });
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), 'abc');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('The mobile number format is invalid.')).toBeTruthy();
  });

  it('registers an advocate with the mobile number and OTP only, then saves the profile step', async () => {
    const created = makeUser(['advocate'], { name: 'Advocate' });
    const profiled = makeUser(['advocate'], { name: 'Meera Joshi', email: 'meera@example.test' });
    const fetchMock = mockApi({
      'POST /auth/otp/send': ok({ phone: '+919876543210', expires_in: 600, resend_in: 60 }),
      'POST /auth/register/mobile': { status: 201, body: { success: true, data: tokenSession(created) } },
      'PATCH /account/profile': ok(profiled),
      'PATCH /account/advocate-profile': ok(profiled),
    });
    await renderRouter(routes(rootLayoutFor(null)), { initialUrl: '/register' });

    // Step 1: only the mobile number (no name, email or professional fields).
    expect(screen.getByTestId('invited-client-link')).toBeTruthy();
    expect(screen.queryByLabelText('Full name')).toBeNull();
    expect(screen.queryByLabelText('Email address (optional)')).toBeNull();
    expect(screen.queryByLabelText('Bar enrolment number')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
    await fireEvent.changeText(await screen.findByTestId('otp-code'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify and create account' }));

    expect(requestBody(fetchMock, '/auth/register/mobile')).toMatchObject({ role: 'advocate', phone: '+919876543210', code: '123456', locale: 'en' });
    expect(requestBody(fetchMock, '/auth/register/mobile')).not.toHaveProperty('name');

    // Step 2: the profile (name, optional email, enrolment number, State Bar Council); the name is needed.
    expect(await screen.findByTestId('advocate-profile-step')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('profile-step-submit'));
    expect(await screen.findByText('Enter your name.')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('profile-name'), 'Meera Joshi');
    await fireEvent.changeText(screen.getByTestId('profile-email'), 'meera@example.test');
    await fireEvent.changeText(screen.getByTestId('profile-enrollment'), 'D/123/2020');
    await fireEvent.changeText(screen.getByTestId('profile-council'), 'Bar Council of Delhi');
    await fireEvent.press(screen.getByTestId('profile-step-submit'));

    await waitFor(() => expect(screen).toHavePathname('/advocate'));
    expect(requestBody(fetchMock, '/account/profile')).toEqual({ name: 'Meera Joshi', email: 'meera@example.test' });
    expect(requestBody(fetchMock, '/account/advocate-profile')).toEqual({ enrollment_number: 'D/123/2020', bar_council: 'Bar Council of Delhi' });
  });

  it('resets the password in the app with the emailed code, never through the website (#198)', async () => {
    const fetchMock = mockApi({ 'POST /auth/password/forgot': ok(null), 'POST /auth/password/reset': ok(null) });
    await renderRouter(routes(rootLayoutFor(null)), { initialUrl: '/forgot-password' });
    expect(screen.queryByText(/web app/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Email address'), 'asha@example.test');
    await fireEvent.press(screen.getByRole('button', { name: 'Email me a code' }));

    expect(await screen.findByText(/we have emailed a code/)).toBeTruthy();
    expect(screen.queryByTestId('reset-test-code')).toBeNull();
    expect(screen.getByTestId('reset-submit')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('reset-code'), '12 34-56');
    await fireEvent.changeText(screen.getByTestId('reset-password'), 'N3w-pass-phrase');
    await fireEvent.changeText(screen.getByTestId('reset-password-confirm'), 'N3w-pass-phrase');
    await fireEvent.press(screen.getByTestId('reset-submit'));

    expect(await screen.findByTestId('reset-done')).toBeTruthy();
    expect(requestBody(fetchMock, '/auth/password/forgot')).toEqual({ email: 'asha@example.test' });
    expect(requestBody(fetchMock, '/auth/password/reset')).toEqual({
      email: 'asha@example.test', code: '123456', password: 'N3w-pass-phrase', password_confirmation: 'N3w-pass-phrase',
    });
  });

  it('shows a wrong code next to the field and the local test code only in test mode', async () => {
    mockApi({
      'POST /auth/password/forgot': ok({ test_code: '654321' }),
      'POST /auth/password/reset': { status: 422, body: { success: false, message: 'The code is not correct.', errors: { code: ['The code is not correct.'] } } },
    });
    await renderRouter(routes(rootLayoutFor(null)), { initialUrl: '/forgot-password' });
    await fireEvent.changeText(screen.getByLabelText('Email address'), 'asha@example.test');
    await fireEvent.press(screen.getByTestId('forgot-send'));

    expect(await screen.findByTestId('reset-test-code')).toHaveTextContent(/654321/);
    await fireEvent.changeText(screen.getByTestId('reset-code'), '000000');
    await fireEvent.changeText(screen.getByTestId('reset-password'), 'N3w-pass-phrase');
    await fireEvent.changeText(screen.getByTestId('reset-password-confirm'), 'N3w-pass-phrase');
    await fireEvent.press(screen.getByTestId('reset-submit'));
    expect((await screen.findAllByText('The code is not correct.')).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('reset-done')).toBeNull();
  });
});

describe('session restore and sign-out', () => {
  it('restores a stored token and validates it with /auth/me', async () => {
    await saveSession({ token: '1|lw_saved', expiresAt: '2099-01-01T00:00:00+00:00' });
    const fetchMock = mockApi({ 'GET /auth/me': ok(makeUser(['advocate'])) });

    await renderRouter(routes(restoringRoot()), { initialUrl: '/' });

    await waitFor(() => expect(screen).toHavePathname('/advocate'));
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/me'))!;
    expect(new Headers((init as RequestInit).headers).get('Authorization')).toBe('Bearer 1|lw_saved');
  });

  it('forgets a revoked token and shows the welcome screen', async () => {
    await saveSession({ token: '1|lw_revoked', expiresAt: null });
    mockApi({ 'GET /auth/me': { status: 401, body: { success: false, message: 'Unauthenticated.', code: 'unauthenticated' } } });

    await renderRouter(routes(restoringRoot()), { initialUrl: '/' });

    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    expect(await loadSession()).toBeNull();
  });

  it('drops expired tokens without calling the API', async () => {
    await saveSession({ token: '1|lw_old', expiresAt: '2000-01-01T00:00:00+00:00' });
    expect(await loadSession()).toBeNull();
  });

  it('signs out from the side menu: revokes the token and returns to welcome', async () => {
    await saveSession({ token: '1|lw_saved', expiresAt: null });
    const fetchMock = mockApi({
      'GET /auth/me': ok(makeUser(['client'])),
      'GET /account/devices': ok([]),
      'POST /auth/logout': ok(null),
    });
    await renderRouter(routes(restoringRoot()), { initialUrl: '/' });
    await waitFor(() => expect(screen).toHavePathname('/client'));

    // Sign out lives in the side menu (not on the More screen).
    await fireEvent.press(await screen.findByTestId('open-profile-drawer'));
    await fireEvent.press(await screen.findByTestId('drawer-sign-out'));

    await waitFor(() => expect(screen).toHavePathname('/welcome'));
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/logout'))!;
    expect(new Headers((init as RequestInit).headers).get('Authorization')).toBe('Bearer 1|lw_saved');
    expect(await loadSession()).toBeNull();
  });
});

describe('account settings', () => {
  it('shows advocate verification as optional and lists signed-in devices', async () => {
    mockApi({
      'GET /account/devices': ok([
        { id: '3', name: 'This phone', last_used_at: null, created_at: null, expires_at: null, current: true },
        { id: '4', name: 'Old tablet', last_used_at: '2026-12-01T10:00:00+00:00', created_at: null, expires_at: null, current: false },
      ]),
    });
    await renderRouter(routes(rootLayoutFor(makeUser(['advocate']))), { initialUrl: '/advocate/settings' });

    expect(screen.getByTestId('verification-status')).toHaveTextContent('Not verified');
    await fireEvent.press(screen.getByTestId('more-sign-in'));
    expect(await screen.findByText('Old tablet')).toBeTruthy();
    expect(screen.getByText('This device')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out Old tablet' })).toBeTruthy();
  });

  it('saves the language choice to the profile', async () => {
    const user = makeUser(['client']);
    const fetchMock = mockApi({ 'GET /account/devices': ok([]), 'PATCH /account/profile': ok({ ...user, locale: 'hi' }) });
    // The language is chosen in More → Display (removed from the profile, 2026-12-23).
    await renderRouter(routes(rootLayoutFor(user)), { initialUrl: '/client/settings/display' });

    await fireEvent.press(screen.getByTestId('locale-hi'));
    await waitFor(() => expect(requestBody(fetchMock, '/account/profile')).toEqual({ locale: 'hi' }));
    expect((await screen.findAllByText('डैशबोर्ड')).length).toBeGreaterThan(0);
  });

  it('tells a Super Admin to use the web panel', async () => {
    await renderRouter(routes(rootLayoutFor(makeUser(['super_admin']))), { initialUrl: '/' });
    expect(screen.getByText('Use the web panel')).toBeTruthy();
  });
});
