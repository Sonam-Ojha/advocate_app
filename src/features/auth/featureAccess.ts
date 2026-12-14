/**
 * Feature availability of the signed-in person (Phase 16): `auth/me` carries `data.features` =
 * `{key: {enabled, reason}}`, decided by the server (App\Services\Features\FeatureGate: platform switch, per-user / role /
 * plan overrides, verification requirement). The app only hides or explains entry points with it; the server still refuses
 * a request for a disabled feature. A key the server did not send counts as enabled (older servers).
 */
import type { AuthUser } from './types';

export const FEATURE_KEYS = ['ai_assistant', 'billing', 'network', 'court_tracker', 'messaging', 'community'] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureReason = 'disabled' | 'restricted' | 'verification_required';

export interface FeatureState {
  enabled: boolean;
  reason: FeatureReason | null;
}

const ENABLED: FeatureState = { enabled: true, reason: null };

export function featureState(user: Pick<AuthUser, 'features'> | null | undefined, key: FeatureKey): FeatureState {
  const state = user?.features?.[key];
  if (!state || typeof state.enabled !== 'boolean') return ENABLED;
  return { enabled: state.enabled, reason: state.enabled ? null : (state.reason ?? 'disabled') };
}

export function featureEnabled(user: Pick<AuthUser, 'features'> | null | undefined, key: FeatureKey): boolean {
  return featureState(user, key).enabled;
}

/** The user-level switches as the `{key: boolean}` map the More links already read from the public configuration. */
export function featureFlags(user: Pick<AuthUser, 'features'> | null | undefined): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  for (const key of FEATURE_KEYS) if (user?.features?.[key]) flags[key] = featureEnabled(user, key);
  return flags;
}
