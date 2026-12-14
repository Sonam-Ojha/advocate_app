/**
 * Platform referral program, "Invite and earn" (Phase 17 group C, docs/REFERRAL_AND_REWARDS.md). Not the Phase 13
 * advocate-to-advocate case referral (`features/network`). Rewards are non-cash only: no wallet, balance or withdrawal.
 * Field names are the API's (`MyReferralController`, `ReferralPayloads`); the website keeps the same shapes in
 * `frontend/src/features/referrals/types.ts` — keep in sync.
 */

export const REWARD_TYPES = ['discount_coupon', 'extra_days', 'extra_ai', 'feature_access'] as const;
export type RewardType = (typeof REWARD_TYPES)[number];

export const REFERRAL_STATUSES = ['registered', 'qualified', 'rewarded', 'rejected'] as const;
export type PlatformReferralStatus = (typeof REFERRAL_STATUSES)[number];

export const REWARD_STATUSES = ['pending', 'granted', 'expired', 'revoked'] as const;
export type RewardStatus = (typeof REWARD_STATUSES)[number];

export type QualificationRule = 'verified_phone_and_cases' | 'first_payment';
export type CouponDiscountType = 'percent' | 'fixed';

/** The portal a person uses the program from: advocates through `/billing/referral`, clients through `/my/referral`. */
export type ReferralPortal = 'advocate' | 'client';

/** `GET …/referral`: while the program is closed `enabled` is false and only the person's own counts are sent. */
export interface MyReferralSummary {
  enabled: boolean;
  code: string | null;
  link: string | null;
  rewards: {
    referrer: { type: RewardType; value: number } | null;
    referee: { type: RewardType; value: number } | null;
  } | null;
  qualification: { rule: QualificationRule | null; min_cases: number } | null;
  ends_at: string | null;
  counts: { invited: number; qualified: number; rewards_granted: number };
}

/** Someone who registered with my code (masked name "First L."). */
export interface MyReferral {
  uuid: string;
  referee: string;
  status: PlatformReferralStatus;
  registered_at: string | null;
  qualified_at: string | null;
  rewarded_at: string | null;
}

/** A reward of mine (as the one who invited or the one invited). `coupon_code` only while a coupon reward is granted. */
export interface ReferralRewardItem {
  uuid: string;
  referral?: string | null;
  beneficiary: 'referrer' | 'referee';
  type: RewardType;
  value: number;
  feature_key: string | null;
  discount_type: CouponDiscountType | null;
  status: RewardStatus;
  pending_reason: string | null;
  expires_at: string | null;
  granted_at: string | null;
  revoked_at: string | null;
  coupon_code?: string | null;
}
