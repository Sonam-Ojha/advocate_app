import type { SubscriptionAccess } from '@/features/billing/types';
import type { UserPreferencesSummary } from '@/features/preferences/types';

import type { FeatureState } from './featureAccess';

/**
 * Roles mirror backend App\Enums\PlatformRole. The mobile app serves
 * advocates and clients; Super Admin uses the web panel only (the API
 * refuses to issue Super Admin tokens).
 */
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADVOCATE: 'advocate',
  CLIENT: 'client',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export type RegistrableRole = Exclude<Role, 'super_admin'>;

export type AdvocateVerificationStatus = 'unverified' | 'pending' | 'verified';

/** Mirrors backend App\Http\Resources\UserResource (same as the web copy). */
export interface AuthUser {
  uuid: string;
  name: string;
  email: string | null;
  phone: string | null;
  email_verified_at: string | null;
  phone_verified_at: string | null;
  locale: string;
  status: 'active' | 'suspended' | 'deactivated';
  has_password: boolean;
  roles: Role[];
  permissions: string[];
  advocate_profile: {
    enrollment_number: string | null;
    bar_council: string | null;
    verification_status: AdvocateVerificationStatus;
  } | null;
  /** Advocates only (Phase 11): where their subscription stands. Absent for other roles. */
  subscription?: SubscriptionAccess | null;
  /** Phase 15 (D1, D2): theme and text size saved on the server, applied at start-up. */
  preferences?: UserPreferencesSummary | null;
  /** Phase 16: which features the server allows this person (see featureAccess.ts). Absent on older servers. */
  features?: Partial<Record<string, FeatureState>>;
  last_login_at: string | null;
  created_at: string | null;
}

/** Response of every mobile sign-in / registration endpoint. */
export interface TokenSession {
  user: AuthUser;
  token: string;
  token_type: 'Bearer';
  expires_at: string | null;
  /**
   * Phase 18: only after a registration with a client invitation. Accepted at once when the registration OTP proved the invited
   * number; an email match waits for the verified address (#196), then the client accepts on the invitation screen.
   */
  invitation?: { accepted: true; client_name: string; cases_count: number } | { accepted: false; requires: 'email_verification' };
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  hasRole: (role: Role | Role[]) => boolean;
  /** Stores the token securely and signs the user in. */
  signIn: (session: TokenSession) => Promise<void>;
  /** Replaces the user after a profile update. */
  setUser: (user: AuthUser) => void;
  /** Revokes this device's token (or all tokens) and forgets it locally. */
  signOut: (options?: { everywhere?: boolean }) => Promise<void>;
}

/** Mobile home route for each role. */
export const ROLE_HOME = {
  advocate: '/advocate',
  client: '/client',
} as const;
