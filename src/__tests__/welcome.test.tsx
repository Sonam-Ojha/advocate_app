import { render, screen, waitFor } from '@testing-library/react-native';
import { act } from 'react';

import WelcomeScreen from '@/app/(auth)/welcome';
import i18n from '@/lib/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { mockFetchRoutes, testQueryClient } from '@/test/utils';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  // Phase 15: AppProviders sets the navigation theme.
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
  DarkTheme: { dark: true, colors: {}, fonts: {} },
}));

const health = {
  success: true,
  data: {
    status: 'ok',
    version: 'v1',
    checks: { database: { status: 'ok' }, cache: { status: 'ok' }, redis: { status: 'ok' } },
    timestamp: '2026-12-08T00:00:00Z',
  },
};

function renderWelcome() {
  return render(
    <AppProviders queryClient={testQueryClient()}>
      <WelcomeScreen />
    </AppProviders>,
  );
}

describe('WelcomeScreen', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows live API status from /api/v1/health', async () => {
    const fetchMock = mockFetchRoutes({ '/health': health });
    await renderWelcome();

    await waitFor(() => expect(screen.getByTestId('status-database')).toHaveTextContent('OK'));
    expect(screen.getByTestId('status-api')).toHaveTextContent('OK');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/health$/), expect.anything());
  });

  it('reports an unreachable API honestly', async () => {
    await renderWelcome(); // default fetch mock rejects
    expect(await screen.findByTestId('status-unreachable')).toBeTruthy();
  });

  it('renders in Hindi', async () => {
    mockFetchRoutes({ '/health': health });
    await act(() => i18n.changeLanguage('hi'));
    await renderWelcome();
    expect(await screen.findByText('LegalWorkspace में आपका स्वागत है')).toBeTruthy();
  });
});
