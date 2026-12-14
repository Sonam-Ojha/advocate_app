import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Where the Sanctum token is kept between app launches.
 *
 * - iOS / Android: expo-secure-store (Keychain / Keystore), readable only
 *   after the device has been unlocked once, never backed up to other devices.
 * - Expo web preview (development only): AsyncStorage, i.e. localStorage.
 *   Browsers have no secure enclave; the production web app uses the cookie
 *   session instead (see KNOWN_ISSUES).
 */
export const TOKEN_STORAGE_KEY = 'lw.auth.session';

export interface StoredSession {
  token: string;
  expiresAt: string | null;
}

const useSecureStore = Platform.OS !== 'web';

async function read(): Promise<string | null> {
  return useSecureStore ? SecureStore.getItemAsync(TOKEN_STORAGE_KEY) : AsyncStorage.getItem(TOKEN_STORAGE_KEY);
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    const raw = await read();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.token) return null;
    if (parsed.expiresAt && Date.parse(parsed.expiresAt) <= Date.now()) {
      await clearSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSession(session: StoredSession): Promise<void> {
  const raw = JSON.stringify(session);
  if (useSecureStore) {
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, raw, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  } else {
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, raw);
  }
}

export async function clearSession(): Promise<void> {
  try {
    if (useSecureStore) await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
    else await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Nothing stored.
  }
}
