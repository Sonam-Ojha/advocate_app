import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { ToastProvider } from '@/components/ui/Toast';
import { AuthProvider } from '@/features/auth/AuthProvider';
import type { AuthUser } from '@/features/auth/types';
import { BrandingProvider } from '@/features/branding/BrandingProvider';
import { PreferenceSync } from '@/features/preferences/appearance';
import i18n from '@/lib/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';

interface AppProvidersProps {
  children: ReactNode;
  queryClient?: QueryClient;
  initialUser?: AuthUser | null;
  /** Extra UI drawn over the app inside the theme (the app lock, Phase 15). */
  overlay?: ReactNode;
  /**
   * Drawn over everything, with the branding and session but outside the theme boundary, so a
   * change of colour scheme does not re-mount it (the animated splash).
   */
  splash?: ReactNode;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
}

/**
 * Providers of the whole app. The query cache and the session sit above the ThemeProvider, which
 * re-mounts everything below it when the colour scheme changes (Phase 15, D1).
 */
export function AppProviders({ children, queryClient, initialUser, overlay, splash }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient());

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <BrandingProvider>
          <AuthProvider initialUser={initialUser}>
            <PreferenceSync />
            <ThemeProvider>
              <ToastProvider>
                {children}
                {overlay}
              </ToastProvider>
            </ThemeProvider>
            {splash}
          </AuthProvider>
        </BrandingProvider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
