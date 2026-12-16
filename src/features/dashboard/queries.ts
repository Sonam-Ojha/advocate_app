import { useQuery } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api/client';

import type { AdvocateDashboardData, ClientDashboardData } from './types';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  advocate: ['dashboard', 'advocate'] as const,
  client: ['dashboard', 'client'] as const,
};

export function useAdvocateDashboard() {
  return useQuery({
    queryKey: dashboardKeys.advocate,
    queryFn: () => apiRequest<AdvocateDashboardData>('/dashboard/advocate'),
  });
}

export function useClientDashboard() {
  return useQuery({
    queryKey: dashboardKeys.client,
    queryFn: () => apiRequest<ClientDashboardData>('/dashboard/client'),
  });
}

