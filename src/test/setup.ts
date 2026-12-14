/* Global Jest setup for the mobile app. */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Network is never reached from tests; each test stubs the responses it needs.
beforeEach(() => {
  global.fetch = jest.fn(() => Promise.reject(new Error('fetch not mocked'))) as jest.Mock;
});

// In-memory Keychain/Keystore stand-in for expo-secure-store.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
    getItemAsync: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    setItemAsync: jest.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    }),
    __reset: () => store.clear(),
  };
});

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
});

// Native date / time picker (Phase 07): a text box that "picks" the typed
// YYYY-MM-DD or HH:MM value, so tests can drive DateField / TimeField.
jest.mock('@react-native-community/datetimepicker', () => {
  const { createElement } = require('react');
  const { TextInput } = require('react-native');
  function MockDateTimePicker(props: {
    mode?: 'date' | 'time';
    testID?: string;
    onChange?: (event: unknown, date?: Date) => void;
  }) {
    return createElement(TextInput, {
      testID: props.testID ?? 'datetime-picker',
      onChangeText: (text: string) => {
        const date =
          props.mode === 'time'
            ? new Date(2000, 0, 1, Number(text.slice(0, 2)), Number(text.slice(3, 5)))
            : new Date(Number(text.slice(0, 4)), Number(text.slice(5, 7)) - 1, Number(text.slice(8, 10)), 12);
        props.onChange?.({ type: 'set', nativeEvent: { timestamp: date.getTime(), utcOffset: 0 } }, date);
      },
    });
  }
  return { __esModule: true, default: MockDateTimePicker, DateTimePickerAndroid: { open: jest.fn(), dismiss: jest.fn() } };
});

// Push notifications (Phase 07): no device, no permission prompt, no token unless a test sets one up.
jest.mock('expo-device', () => ({ isDevice: false, deviceName: 'Test device', modelName: 'Test model' }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'undetermined', granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'denied', granted: false, canAskAgain: false })),
  getExpoPushTokenAsync: jest.fn(() => Promise.resolve({ type: 'expo', data: 'ExponentPushToken[test-token-0001]' })),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(() => Promise.resolve(null)),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
}));

// Chat (Phase 14): network state, voice messages and the clipboard never touch a device in tests.
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('expo-audio', () => {
  const player = { play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), remove: jest.fn() };
  const recorder = {
    prepareToRecordAsync: jest.fn(() => Promise.resolve()),
    record: jest.fn(),
    stop: jest.fn(() => Promise.resolve()),
    uri: 'file:///voice.m4a',
    currentTime: 3,
  };
  return {
    RecordingPresets: { HIGH_QUALITY: {} },
    requestRecordingPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, status: 'granted', canAskAgain: true })),
    setAudioModeAsync: jest.fn(() => Promise.resolve()),
    useAudioPlayer: jest.fn(() => player),
    useAudioPlayerStatus: jest.fn(() => ({ playing: false, currentTime: 0, duration: 0, didJustFinish: false })),
    useAudioRecorder: jest.fn(() => recorder),
    useAudioRecorderState: jest.fn(() => ({ isRecording: false, durationMillis: 0 })),
  };
});

// Biometric app lock (Phase 15, D7): a device with a fingerprint sensor and one finger enrolled;
// tests change the answers per case.
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(() => Promise.resolve(true)),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([1])),
  authenticateAsync: jest.fn(() => Promise.resolve({ success: true })),
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
}));

// Phase 15: the colour scheme and the app lock are module stores; every test starts from the defaults.
beforeEach(() => {
  (require('@/theme/scheme') as typeof import('@/theme/scheme')).resetThemeForTests();
  (require('@/features/security/biometric') as typeof import('@/features/security/biometric')).resetLockForTests();
});
