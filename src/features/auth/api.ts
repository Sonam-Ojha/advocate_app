import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { apiRequest } from '@/lib/api/client';

import type { AuthUser, RegistrableRole, TokenSession } from './types';

export interface OtpSent {
  phone: string;
  expires_in: number;
  resend_in: number;
  /** Only returned by the development test adapter (never in production). */
  test_code?: string | null;
}

/** POST /account/email/verification (Phase 09). */
export interface EmailVerificationSent {
  /** `pending_provider`: no mail service is set up yet, so no email was sent. */
  delivery: 'sent' | 'pending_provider';
  expires_at: string;
  /** Seconds before another code may be requested. */
  resend_after: number;
  /** Only in local development with test codes enabled (never in production). */
  test_code?: string | null;
}

/**
 * GET /account/devices (Phase 19, D3): app sign-ins (`kind: app`, a token id) and website sessions (`kind: web`, a uuid; advocates
 * only, clients cannot use the website). Mirrors the website's `Device` type.
 */
export type DeviceKind = 'app' | 'web';

export interface DeviceSession {
  id: string;
  /** Missing in answers from before Phase 19: an app sign-in. */
  kind?: DeviceKind;
  name: string;
  /** Masked network of a website session (e.g. `203.0.113.0/24`); null for app sign-ins. */
  network?: string | null;
  last_used_at: string | null;
  created_at: string | null;
  expires_at: string | null;
  current: boolean;
}

interface RegistrationFields {
  name: string;
  role: RegistrableRole;
  locale?: string;
  enrollment_number?: string | null;
  bar_council?: string | null;
  /** Phase 18: a client portal invitation token; lets an invited client register while client sign-up is closed. */
  invitation_token?: string | null;
}

/** Shown in "signed-in devices" (web and app account settings). */
export function deviceName(): string {
  const name = Device.deviceName || Device.modelName || Platform.OS;
  return name.slice(0, 100);
}

const post = <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'POST', body });

export const authApi = {
  me: (token?: string) => apiRequest<AuthUser>('/auth/me', token === undefined ? {} : { token }),

  login: (body: { email: string; password: string }) =>
    post<TokenSession>('/auth/login', { ...body, device_name: deviceName() }),

  sendOtp: (body: { phone: string; purpose: 'login' | 'register' }) => post<OtpSent>('/auth/otp/send', body),
  otpLogin: (body: { phone: string; code: string }) =>
    post<TokenSession>('/auth/otp/login', { ...body, device_name: deviceName() }),

  registerEmail: (body: RegistrationFields & { email: string; password: string; password_confirmation: string }) =>
    post<TokenSession>('/auth/register/email', { ...body, device_name: deviceName() }),
  /** An advocate may send the number and code only (name and details follow on the profile step); a client sends a name. */
  registerMobile: (body: Omit<RegistrationFields, 'name'> & { name?: string; phone: string; code: string; email?: string | null }) =>
    post<TokenSession>('/auth/register/mobile', { ...body, device_name: deviceName() }),

  /** The server emails a code (app, #198); `test_code` only in local test mode. */
  forgotPassword: (body: { email: string }) => post<{ test_code?: string } | null>('/auth/password/forgot', body),
  resetPassword: (body: { email: string; code: string; password: string; password_confirmation: string }) =>
    post<null>('/auth/password/reset', body),

  logout: () => post<null>('/auth/logout'),
  /** Ends every app sign-in and (Phase 19) every website session of the account. */
  logoutAll: () => post<null>('/auth/logout-all'),
};

export const accountApi = {
  updateProfile: (body: { name?: string; email?: string | null; locale?: string }) =>
    apiRequest<AuthUser>('/account/profile', { method: 'PATCH', body }),
  updatePassword: (body: { current_password?: string; password: string; password_confirmation: string }) =>
    apiRequest<AuthUser>('/account/password', { method: 'PUT', body }),
  updateAdvocateProfile: (body: { enrollment_number: string | null; bar_council: string | null }) =>
    apiRequest<AuthUser>('/account/advocate-profile', { method: 'PATCH', body }),
  /** Email ownership (Phase 09): a one-time code to the profile email, then the code back. */
  sendEmailVerification: () => apiRequest<EmailVerificationSent>('/account/email/verification', { method: 'POST' }),
  verifyEmail: (code: string) => apiRequest<{ user: AuthUser }>('/account/email/verify', { method: 'POST', body: { code } }),
  devices: () => apiRequest<DeviceSession[]>('/account/devices'),
  revokeDevice: (id: string) => apiRequest<null>(`/account/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** Ends one website session (Phase 19, D3; takes effect on that browser's next request). */
  endWebSession: (uuid: string) => apiRequest<null>(`/account/sessions/${encodeURIComponent(uuid)}`, { method: 'DELETE' }),
};
