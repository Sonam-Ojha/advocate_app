import { render, screen } from '@testing-library/react-native';
import { act } from 'react';

import WelcomeScreen from '@/app/(auth)/welcome';
import i18n from '@/lib/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { getActiveScheme, resetThemeForTests, setThemePreference } from '@/theme/scheme';
import { testQueryClient } from '@/test/utils';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
  // Phase 15: AppProviders sets the navigation theme.
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
  DarkTheme: { dark: true, colors: {}, fonts: {} },
}));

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

  it('shows only the brand and the sign-in / create-account actions', async () => {
    await renderWelcome();
    expect(await screen.findByTestId('welcome-sign-in')).toBeTruthy();
    expect(screen.getByTestId('welcome-register')).toBeTruthy();
    // No language picker, system status or layout info on the signed-out screen.
    expect(screen.queryByText('English')).toBeNull();
    expect(screen.queryByTestId('status-api')).toBeNull();
    expect(screen.queryByTestId('layout-info')).toBeNull();
  });

  it('starts in English', () => {
    expect(i18n.language).toBe('en');
  });

  it('is drawn light while signed out, even with a dark preference', async () => {
    setThemePreference('dark', { remember: false });
    await renderWelcome();
    await screen.findByTestId('welcome-sign-in');
    expect(getActiveScheme()).toBe('light');
    resetThemeForTests();
  });

  it('renders in Hindi', async () => {
    await act(() => i18n.changeLanguage('hi'));
    await renderWelcome();
    expect(await screen.findByText('चलिए शुरू करते हैं')).toBeTruthy();
  });
});
