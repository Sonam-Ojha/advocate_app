import { createContext, useContext } from 'react';

import { env } from '@/config/env';

export interface Branding {
  appName: string;
  companyName: string;
  supportEmail: string | null;
  logoUrl: string | null;
}

export const defaultBranding: Branding = {
  appName: env.appName,
  companyName: env.companyName,
  supportEmail: null,
  logoUrl: null,
};

export const BrandingContext = createContext<Branding>(defaultBranding);

export function useBranding(): Branding {
  return useContext(BrandingContext);
}
