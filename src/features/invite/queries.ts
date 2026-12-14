/**
 * The signed-in person's own platform referral data (Phase 17 D13). Advocates read it inside the billing area
 * (`/billing/referral…`), clients inside their portal (`/my/referral…`). Read only: codes are made by the server.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryString } from '@/features/practice/queries';
import type { Paginated } from '@/features/practice/types';
import { apiRequest } from '@/lib/api/client';

import type { MyReferral, MyReferralSummary, ReferralPortal, ReferralRewardItem } from './types';

/** Query keys (`['platform-referrals', portal, …]`, as on the website). */
export const myReferralKeys = {
  all: ['platform-referrals'] as const,
  summary: (portal: ReferralPortal) => ['platform-referrals', portal, 'summary'] as const,
  referrals: (portal: ReferralPortal, page: number) => ['platform-referrals', portal, 'referrals', page] as const,
  rewards: (portal: ReferralPortal, page: number) => ['platform-referrals', portal, 'rewards', page] as const,
};

export const referralBase = (portal: ReferralPortal) => (portal === 'advocate' ? '/billing/referral' : '/my/referral');

export function useMyReferral(portal: ReferralPortal) {
  return useQuery({ queryKey: myReferralKeys.summary(portal), queryFn: () => apiRequest<MyReferralSummary>(referralBase(portal)) });
}

export function useMyReferrals(portal: ReferralPortal, page: number, enabled = true) {
  return useQuery({
    queryKey: myReferralKeys.referrals(portal, page),
    queryFn: () => apiRequest<Paginated<MyReferral>>(`${referralBase(portal)}/referrals${queryString({ page, per_page: 10 })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMyRewards(portal: ReferralPortal, page: number, enabled = true) {
  return useQuery({
    queryKey: myReferralKeys.rewards(portal, page),
    queryFn: () => apiRequest<Paginated<ReferralRewardItem>>(`${referralBase(portal)}/rewards${queryString({ page, per_page: 10 })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}
