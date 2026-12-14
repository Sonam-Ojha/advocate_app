import { useQuery } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';
import type { HealthReport, PublicConfig } from '@/lib/api/types';

export function useHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: () => apiRequest<HealthReport>('/health'),
    retry: false,
  });
}

export function usePublicConfig() {
  return useQuery({
    queryKey: ['system', 'config'],
    queryFn: () => apiRequest<PublicConfig>('/config'),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
