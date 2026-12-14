import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { easProjectId, notificationHref, pushAvailable, registeredPushToken, registerPushToken, unregisterPushToken } from '@/features/notifications/push';
import { mockApi } from '@/test/utils';

const mockDevice = { isDevice: false };
const mockConfig: { projectId: string | undefined } = { projectId: undefined };

jest.mock('expo-device', () => ({
  __esModule: true,
  get isDevice() {
    return mockDevice?.isDevice ?? false;
  },
  deviceName: 'Test device',
  modelName: 'Test model',
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      // Read lazily: expo-router asks for the config while modules are still loading.
      const projectId = mockConfig?.projectId;
      return { extra: projectId ? { eas: { projectId } } : {} };
    },
  },
}));

const notifications = jest.mocked(Notifications);
const granted = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>;
const ok = <T>(data: T) => ({ body: { success: true, data } });

beforeEach(async () => {
  mockDevice.isDevice = false;
  mockConfig.projectId = undefined;
  // Forget any token from an earlier test (no request without one).
  await unregisterPushToken();
  jest.clearAllMocks();
});

afterEach(() => jest.restoreAllMocks());

describe('push availability', () => {
  it('does nothing on the web, even on a configured device', async () => {
    mockDevice.isDevice = true;
    mockConfig.projectId = 'project-1';
    jest.replaceProperty(Platform, 'OS', 'web');
    const fetchMock = mockApi({});

    expect(pushAvailable()).toBe(false);
    expect(await registerPushToken()).toBeNull();
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does nothing on a simulator / emulator', async () => {
    mockConfig.projectId = 'project-1';
    const fetchMock = mockApi({});
    expect(pushAvailable()).toBe(false);
    expect(await registerPushToken()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does nothing without an EAS project id', async () => {
    mockDevice.isDevice = true;
    const fetchMock = mockApi({});
    expect(easProjectId()).toBeNull();
    expect(pushAvailable()).toBe(false);
    expect(await registerPushToken()).toBeNull();
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('push registration on a device', () => {
  beforeEach(() => {
    mockDevice.isDevice = true;
    mockConfig.projectId = 'project-1';
  });

  it('asks for permission, registers the Expo token and removes it again on sign-out', async () => {
    notifications.requestPermissionsAsync.mockResolvedValueOnce(granted);
    const fetchMock = mockApi({ 'POST /account/push-tokens': ok({ registered: true }), 'DELETE /account/push-tokens': ok({ registered: false }) });

    expect(await registerPushToken()).toBe('ExponentPushToken[test-token-0001]');
    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'project-1' });
    const post = fetchMock.mock.calls.find(([, init]) => (init as RequestInit).method === 'POST')!;
    expect(String(post[0])).toMatch(/\/account\/push-tokens$/);
    expect(JSON.parse(String((post[1] as RequestInit).body))).toEqual({
      token: 'ExponentPushToken[test-token-0001]',
      platform: 'ios',
      device_name: 'Test device',
    });
    expect(registeredPushToken()).toBe('ExponentPushToken[test-token-0001]');

    await unregisterPushToken();
    const remove = fetchMock.mock.calls.find(([, init]) => (init as RequestInit).method === 'DELETE')!;
    expect(JSON.parse(String((remove[1] as RequestInit).body))).toEqual({ token: 'ExponentPushToken[test-token-0001]' });
    expect(registeredPushToken()).toBeNull();
  });

  it('creates the Android channel first and reports the android platform', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    notifications.getPermissionsAsync.mockResolvedValueOnce(granted);
    const fetchMock = mockApi({ 'POST /account/push-tokens': ok({ registered: true }) });

    expect(await registerPushToken()).toBe('ExponentPushToken[test-token-0001]');
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith('default', expect.objectContaining({ importance: 3 }));
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toMatchObject({ platform: 'android' });
  });

  it('registers nothing when permission is refused', async () => {
    const fetchMock = mockApi({});
    expect(await registerPushToken()).toBeNull();
    expect(notifications.requestPermissionsAsync).toHaveBeenCalled();
    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never throws when the API refuses the token', async () => {
    notifications.requestPermissionsAsync.mockResolvedValueOnce(granted);
    mockApi({ 'POST /account/push-tokens': { status: 422, body: { success: false, message: 'Invalid', errors: { token: ['Invalid'] } } } });
    expect(await registerPushToken()).toBeNull();
    expect(registeredPushToken()).toBeNull();
  });
});

describe('notification taps', () => {
  it('opens the hearing for advocates and the case for clients', () => {
    expect(notificationHref({ kind: 'hearing_reminder', case: 'case-1', hearing: 'hearing-1' }, 'advocate')).toBe('/advocate/hearings/hearing-1');
    expect(notificationHref({ case: 'case-1' }, 'advocate')).toBe('/advocate/cases/case-1');
    expect(notificationHref({ case: 'case-1', hearing: 'hearing-1' }, 'client')).toBe('/client/cases/case-1');
    expect(notificationHref({ hearing: 'hearing-1' }, 'client')).toBeNull();
    expect(notificationHref(null, 'advocate')).toBeNull();
    expect(notificationHref({ case: 42 }, 'advocate')).toBeNull();
    // Phase 14: chat, community posts and groups.
    expect(notificationHref({ type: 'chat', conversation: 'conv-1' }, 'advocate')).toBe('/advocate/chat/conv-1');
    expect(notificationHref({ type: 'chat', conversation: 'conv-1' }, 'client')).toBe('/client/chat/conv-1');
    expect(notificationHref({ type: 'post', post: 'post-1' }, 'advocate')).toBe('/advocate/chat/community/post-1');
    expect(notificationHref({ type: 'group', group: 'grp-1' }, 'advocate')).toBe('/advocate/chat/groups/grp-1');
    expect(notificationHref({ type: 'group_invitation', group: 'grp-1' }, 'advocate')).toBe('/advocate/chat/groups/invitations');
    expect(notificationHref({ type: 'post', post: 'post-1' }, 'client')).toBeNull();
  });
});
