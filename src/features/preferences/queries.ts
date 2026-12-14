import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/context';
import { dashboardKeys } from '@/features/dashboard/queries';
import { apiRequest } from '@/lib/api/client';

import type { OnboardingAction, Preferences, PreferencesResetSection, PreferencesUpdate, TipKey } from './types';

export const preferenceKeys = {
  all: ['preferences'] as const,
};

/** GET /account/preferences (advocates and clients). */
export function usePreferences(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: preferenceKeys.all,
    queryFn: () => apiRequest<Preferences>('/account/preferences'),
    enabled: enabled && !!user,
    staleTime: 60_000,
    retry: false,
  });
}

/**
 * PATCH /account/preferences. The answer replaces the cached preferences; the theme and text
 * size are also written into the signed-in user (`auth/me` `preferences`) so start-up sync agrees.
 */
export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  const { user, setUser } = useAuth();
  return useMutation({
    mutationFn: (body: PreferencesUpdate) => apiRequest<Preferences>('/account/preferences', { method: 'PATCH', body }),
    onSuccess: (preferences) => {
      queryClient.setQueryData(preferenceKeys.all, preferences);
      if (user) setUser({ ...user, preferences: { theme: preferences.theme, font_size: preferences.font_size } });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

/** POST /account/preferences/reset. */
export function useResetPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (section: PreferencesResetSection) => apiRequest<Preferences>('/account/preferences/reset', { method: 'POST', body: { section } }),
    onSuccess: (preferences) => {
      queryClient.setQueryData(preferenceKeys.all, preferences);
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

/** PATCH /account/onboarding: dismiss, resume, replay, complete or mark a tip seen. */
export function useOnboardingAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { action: OnboardingAction; tip?: TipKey | string }) =>
      apiRequest<Preferences>('/account/onboarding', { method: 'PATCH', body: input }),
    onMutate: (input) => {
      // Seen tips disappear at once (the server confirms in the background).
      if (input.action === 'seen' && input.tip) {
        queryClient.setQueryData<Preferences>(preferenceKeys.all, (old) =>
          old ? { ...old, onboarding: { ...old.onboarding, seen_tips: [...new Set([...old.onboarding.seen_tips, input.tip as string])] } } : old,
        );
      }
    },
    // The endpoint answers with the whole preferences payload.
    onSuccess: (result) => {
      if (result && typeof result === 'object' && 'onboarding' in result) queryClient.setQueryData(preferenceKeys.all, result);
    },
  });
}
