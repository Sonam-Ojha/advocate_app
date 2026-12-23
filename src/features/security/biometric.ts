/**
 * App lock with biometrics (Phase 15, D7). The lock only guards the session token that is already
 * in SecureStore: nothing biometric and no password is stored. The switch is per device (a
 * SecureStore flag) and is cleared on sign-out and when the server rejects the token.
 * Pending native-device verification (no emulator or device testing in Phase 15).
 */
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { useSyncExternalStore } from 'react';

export const BIOMETRIC_LOCK_KEY = 'lw.biometricLock';
/** Lock again after the app was in the background this long. */
export const LOCK_AFTER_BACKGROUND_MS = 60_000;

export type BiometricKind = 'fingerprint' | 'face' | 'iris';

export interface BiometricSupport {
  available: boolean;
  /** Why it cannot be used: in the browser, no sensor, or nothing enrolled on the device. */
  reason: 'web' | 'no_hardware' | 'not_enrolled' | 'error' | null;
  kinds: BiometricKind[];
}

/** What the device calls its biometric: Face ID / Touch ID on iPhone, face unlock / fingerprint on Android. */
export type BiometricMethod = 'faceId' | 'touchId' | 'face' | 'fingerprint' | 'iris' | 'biometric';

export function biometricMethod(kinds: BiometricKind[], os: string = Platform.OS): BiometricMethod {
  if (os === 'ios') return kinds.includes('fingerprint') && !kinds.includes('face') ? 'touchId' : 'faceId';
  if (os === 'android') {
    if (kinds.includes('fingerprint')) return 'fingerprint';
    if (kinds.includes('face')) return 'face';
    if (kinds.includes('iris')) return 'iris';
    return 'fingerprint';
  }
  return 'biometric';
}

export async function biometricSupport(): Promise<BiometricSupport> {
  if (Platform.OS === 'web') return { available: false, reason: 'web', kinds: [] };
  try {
    if (!(await LocalAuthentication.hasHardwareAsync())) return { available: false, reason: 'no_hardware', kinds: [] };
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const kinds = types.map((type): BiometricKind => {
      if (type === LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) return 'face';
      if (type === LocalAuthentication.AuthenticationType.IRIS) return 'iris';
      return 'fingerprint';
    });
    if (!(await LocalAuthentication.isEnrolledAsync())) return { available: false, reason: 'not_enrolled', kinds };
    return { available: true, reason: null, kinds };
  } catch {
    return { available: false, reason: 'error', kinds: [] };
  }
}

export interface UnlockResult {
  success: boolean;
  /** Error code from the system (e.g. user_cancel, lockout). */
  error: string | null;
}

/**
 * Shows the system prompt: Face ID / Touch ID on iPhone (needs the NSFaceIDUsageDescription from app.config's
 * expo-local-authentication plugin, so a development or store build, not Expo Go), fingerprint / face on Android,
 * with the device passcode as fallback (`fallbackLabel` names that button on iPhone).
 */
export async function authenticate(promptMessage: string, cancelLabel: string, fallbackLabel?: string): Promise<UnlockResult> {
  try {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel, fallbackLabel, disableDeviceFallback: false });
    return result.success ? { success: true, error: null } : { success: false, error: result.error ?? 'unknown' };
  } catch {
    return { success: false, error: 'unknown' };
  }
}

export async function isLockEnabled(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await SecureStore.getItemAsync(BIOMETRIC_LOCK_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function setLockEnabled(enabled: boolean): Promise<void> {
  if (enabled) await SecureStore.setItemAsync(BIOMETRIC_LOCK_KEY, '1', { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  else await SecureStore.deleteItemAsync(BIOMETRIC_LOCK_KEY);
  // Turning it on in settings already proved who it is; turning it off unlocks.
  setSnapshot({ enabled, state: snapshot.state === 'checking' ? 'unlocked' : enabled ? snapshot.state : 'unlocked' });
}

/** Sign-out and a rejected token turn the lock off on this device. */
export async function clearLock(): Promise<void> {
  try {
    await setLockEnabled(false);
  } catch {
    // Nothing stored.
  }
}

// ── Lock state for the whole app (kept outside React so a theme change does not lock again) ──

export type LockState = 'checking' | 'locked' | 'unlocked';
export interface LockSnapshot {
  enabled: boolean;
  state: LockState;
}

let snapshot: LockSnapshot = { enabled: false, state: 'checking' };
let started = false;
const listeners = new Set<() => void>();

function setSnapshot(next: LockSnapshot): void {
  if (next.enabled === snapshot.enabled && next.state === snapshot.state) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

/** Reads the device flag once at start-up: locked when the lock is on. */
export function startLock(): void {
  if (started) return;
  started = true;
  void isLockEnabled().then((on) => setSnapshot({ enabled: on, state: on ? 'locked' : 'unlocked' }));
}

export function lockNow(): void {
  if (snapshot.enabled) setSnapshot({ ...snapshot, state: 'locked' });
}

export function markUnlocked(): void {
  setSnapshot({ ...snapshot, state: 'unlocked' });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const read = () => snapshot;

export function useLock(): LockSnapshot {
  return useSyncExternalStore(subscribe, read, read);
}

/** Tests: forget the start-up read. */
export function resetLockForTests(): void {
  started = false;
  snapshot = { enabled: false, state: 'checking' };
}
