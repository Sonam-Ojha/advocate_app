import { useMemo, type ReactNode } from 'react';

import { usePublicConfig } from '@/features/system/queries';

import { BrandingContext, defaultBranding, type Branding } from './context';

/** Build-time defaults (EXPO_PUBLIC_*) overridden by GET /api/v1/config. */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const { data } = usePublicConfig();

  const branding = useMemo<Branding>(() => {
    if (!data) return defaultBranding;
    return {
      appName: data.branding?.app_name || defaultBranding.appName,
      companyName: data.branding?.company_name || defaultBranding.companyName,
      supportEmail: data.branding?.support_email ?? null,
      logoUrl: data.branding?.logo_url ?? null,
    };
  }, [data]);

  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>;
}
