import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform, Text, type AppStateStatus } from 'react-native';

import AdvocateSecurity from '@/app/advocate/settings/security';
import type { AuthUser } from '@/features/auth/types';
import { AppLock } from '@/features/security/AppLock';
import { BIOMETRIC_LOCK_KEY, biometricSupport, LOCK_AFTER_BACKGROUND_MS, biometricMethod } from '@/features/security/biometric';
import { AppProviders } from '@/providers/AppProviders';
import { makeUser, mockApi, testQueryClient } from '@/test/utils';

const auth = LocalAuthentication as jest.Mocked<typeof LocalAuthentication>;

function layoutWithLock(user: AuthUser | null) {
  const client = testQueryClient();
  return function Root() {
    return (
      <AppProviders queryClient={client} initialUser={user} overlay={<AppLock />}>
        <Slot />
      </AppProviders>
    );
  };
}

function routes(user: AuthUser | null = makeUser(['advocate'])) {
  return {
    _layout: layoutWithLock(user),
    index: () => <Text>home-content</Text>,
    welcome: () => <Text>welcome-stub</Text>,
    'advocate/settings/security': AdvocateSecurity,
  };
}

async function turnLockOn() {
  await SecureStore.setItemAsync(BIOMETRIC_LOCK_KEY, '1');
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  auth.authenticateAsync.mockImplementation(() => Promise.resolve({ success: true }) as never);
  auth.hasHardwareAsync.mockImplementation(() => Promise.resolve(true));
  auth.isEnrolledAsync.mockImplementation(() => Promise.resolve(true));
});

describe('app lock', () => {
  it('does nothing when the lock is off', async () => {
    await renderRouter(routes(), { initialUrl: '/' });
    await waitFor(() => expect(screen.queryByTestId('app-lock-checking')).toBeNull());
    expect(screen.queryByTestId('app-lock')).toBeNull();
    expect(auth.authenticateAsync).not.toHaveBeenCalled();
  });

  it('covers the app on a cold start and unlocks after a successful check', async () => {
    await turnLockOn();
    let finish: (value: { success: true }) => void = () => undefined;
    auth.authenticateAsync.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)) as never);
    await renderRouter(routes(), { initialUrl: '/' });

    expect(await screen.findByTestId('app-lock')).toBeTruthy();
    await waitFor(() => expect(auth.authenticateAsync).toHaveBeenCalledTimes(1));
    await act(async () => finish({ success: true }));
    await waitFor(() => expect(screen.queryByTestId('app-lock')).toBeNull());
    expect(screen.getByText('home-content')).toBeTruthy();
  });

  it('stays locked when the check fails and explains how to continue', async () => {
    await turnLockOn();
    auth.authenticateAsync.mockImplementationOnce(() => Promise.resolve({ success: false, error: 'lockout' }) as never);
    await renderRouter(routes(), { initialUrl: '/' });

    expect(await screen.findByTestId('app-lock-error')).toHaveTextContent(/Not recognised/);
    expect(screen.getByTestId('app-lock')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('app-lock-unlock'));
    await waitFor(() => expect(screen.queryByTestId('app-lock')).toBeNull());
  });

  it('reports a cancelled check', async () => {
    await turnLockOn();
    auth.authenticateAsync.mockImplementationOnce(() => Promise.resolve({ success: false, error: 'user_cancel' }) as never);
    await renderRouter(routes(), { initialUrl: '/' });
    expect(await screen.findByTestId('app-lock-error')).toHaveTextContent(/cancelled/);
  });

  it('lets the person sign out from the lock screen, which turns the lock off', async () => {
    await turnLockOn();
    mockApi({ 'POST /auth/logout': { body: { success: true, data: null } } });
    auth.authenticateAsync.mockImplementation(() => Promise.resolve({ success: false, error: 'user_cancel' }) as never);
    await renderRouter(routes(), { initialUrl: '/' });
    await fireEvent.press(await screen.findByTestId('app-lock-sign-out'));
    await waitFor(() => expect(screen.queryByTestId('app-lock')).toBeNull());
    await waitFor(async () => expect(await SecureStore.getItemAsync(BIOMETRIC_LOCK_KEY)).toBeNull());
  });

  it('locks again after more than a minute in the background', async () => {
    await turnLockOn();
    const handlers: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      const listener = handler as (state: AppStateStatus) => void;
      handlers.push(listener);
      return {
        remove: () => {
          const at = handlers.indexOf(listener);
          if (at >= 0) handlers.splice(at, 1);
        },
      } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    await renderRouter(routes(), { initialUrl: '/' });
    // After renderRouter (it installs fake timers with their own Date).
    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    await waitFor(() => expect(screen.queryByTestId('app-lock')).toBeNull());
    expect(auth.authenticateAsync).toHaveBeenCalledTimes(1);
    const emit = (state: AppStateStatus) => act(async () => handlers.forEach((handler) => handler(state)));

    // A short trip to the background: no lock.
    await emit('background');
    now += 5_000;
    await emit('active');
    expect(screen.queryByTestId('app-lock')).toBeNull();

    // Longer than the timeout: locked and asked again.
    let finish: (value: { success: true }) => void = () => undefined;
    auth.authenticateAsync.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)) as never);
    await emit('background');
    now += LOCK_AFTER_BACKGROUND_MS + 1_000;
    await emit('active');
    expect(await screen.findByTestId('app-lock')).toBeTruthy();
    await act(async () => finish({ success: true }));
    await waitFor(() => expect(screen.queryByTestId('app-lock')).toBeNull());
  });
});

describe('app lock settings', () => {
  it('turns the lock on only after a successful check', async () => {
    auth.authenticateAsync.mockImplementationOnce(() => Promise.resolve({ success: false, error: 'user_cancel' }) as never);
    await renderRouter(routes(), { initialUrl: '/advocate/settings/security' });
    const toggle = await screen.findByTestId('security-toggle');
    await waitFor(() => expect(screen.getByTestId('security-toggle')).not.toBeDisabled());

    await fireEvent(toggle, 'valueChange', true);
    expect(await screen.findByText('Not confirmed. Nothing was changed.')).toBeTruthy();
    expect(await SecureStore.getItemAsync(BIOMETRIC_LOCK_KEY)).toBeNull();

    await fireEvent(screen.getByTestId('security-toggle'), 'valueChange', true);
    expect(await screen.findByText('App lock is on.')).toBeTruthy();
    expect(await SecureStore.getItemAsync(BIOMETRIC_LOCK_KEY)).toBe('1');
    expect(screen.getByTestId('security-toggle')).toBeChecked();
  });

  it('explains when the device has no sensor', async () => {
    auth.hasHardwareAsync.mockImplementation(() => Promise.resolve(false));
    await renderRouter(routes(), { initialUrl: '/advocate/settings/security' });
    expect(await screen.findByTestId('security-unavailable')).toHaveTextContent(/no fingerprint or face sensor/);
    expect(screen.getByTestId('security-toggle')).toBeDisabled();
  });

  it('explains when nothing is enrolled', async () => {
    auth.isEnrolledAsync.mockImplementation(() => Promise.resolve(false));
    await renderRouter(routes(), { initialUrl: '/advocate/settings/security' });
    expect(await screen.findByTestId('security-unavailable')).toHaveTextContent(/No fingerprint or face is set up/);
  });

  it('names the method the way the device does (Face ID / Touch ID on iPhone)', () => {
    expect(biometricMethod(['face'], 'ios')).toBe('faceId');
    expect(biometricMethod(['fingerprint'], 'ios')).toBe('touchId');
    expect(biometricMethod([], 'ios')).toBe('faceId');
    expect(biometricMethod(['face'], 'android')).toBe('face');
    expect(biometricMethod(['fingerprint', 'face'], 'android')).toBe('fingerprint');
    expect(biometricMethod([], 'web')).toBe('biometric');
  });

  it('is not available in the browser', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    expect(await biometricSupport()).toEqual({ available: false, reason: 'web', kinds: [] });
  });
});
