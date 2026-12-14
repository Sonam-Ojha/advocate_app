import { renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AdvocateLayout from '@/app/advocate/_layout';
import AdvocateDashboardScreen from '@/app/advocate/index';
import AdvocateCasesScreen from '@/app/advocate/cases';
import AdvocateHearingsScreen from '@/app/advocate/hearings';
import AdvocateClientsScreen from '@/app/advocate/clients';
import AdvocateSettingsScreen from '@/app/advocate/settings';
import ClientLayout from '@/app/client/_layout';
import ClientDashboardScreen from '@/app/client/index';
import ClientCasesScreen from '@/app/client/cases';
import AdvocateDocumentsLayout from '@/app/advocate/documents/_layout';
import ClientDocumentsLayout from '@/app/client/documents/_layout';
import ClientSettingsScreen from '@/app/client/settings';
import Index from '@/app/index';
import type { AuthUser } from '@/features/auth/types';
import { makeUser, rootLayoutFor } from '@/test/utils';

function routes(user: AuthUser | null) {
  return {
    _layout: rootLayoutFor(user),
    index: Index,
    '(auth)/welcome': () => <Text>welcome-stub</Text>,
    'advocate/_layout': AdvocateLayout,
    'advocate/index': AdvocateDashboardScreen,
    'advocate/cases': AdvocateCasesScreen,
    'advocate/hearings': AdvocateHearingsScreen,
    'advocate/clients': AdvocateClientsScreen,
    'advocate/documents/_layout': AdvocateDocumentsLayout,
    'advocate/documents/index': () => <Text>advocate-documents-stub</Text>,
    'advocate/settings': AdvocateSettingsScreen,
    'advocate/chat': () => <Text>advocate-chat-stub</Text>,
    'client/_layout': ClientLayout,
    'client/index': ClientDashboardScreen,
    'client/cases': ClientCasesScreen,
    'client/documents/_layout': ClientDocumentsLayout,
    'client/documents/index': () => <Text>client-documents-stub</Text>,
    'client/settings': ClientSettingsScreen,
    'client/chat': () => <Text>client-chat-stub</Text>,
    'client/fees': () => <Text>client-fees-stub</Text>,
  };
}

/** Labels of the buttons in the tab bar ("Cases, tab, 2 of 7" → "Cases"). */
function tabLabels(): string[] {
  return screen
    .getAllByRole('button')
    .map((button) => String(button.props.accessibilityLabel ?? ''))
    .filter((label) => /, tab, \d+ of \d+$/.test(label))
    .map((label) => label.replace(/, tab, \d+ of \d+$/, ''));
}

describe('role-based navigation', () => {
  it('sends signed-out users to the welcome screen', async () => {
    await renderRouter(routes(null), { initialUrl: '/' });
    expect(screen).toHavePathname('/welcome');
  });

  it('sends an advocate to the advocate area with advocate tabs', async () => {
    await renderRouter(routes(makeUser(['advocate'])), { initialUrl: '/' });

    expect(screen).toHavePathname('/advocate');
    expect(screen.getAllByText('Advocate dashboard').length).toBeGreaterThan(0);
    // Phase 14 (D7): five tabs; Hearings and Documents stay routes without a tab button; no admin tab.
    expect(tabLabels()).toEqual(['Dashboard', 'Cases', 'Clients', 'Chat', 'More']);
  });

  it('sends a client to the client area with client tabs', async () => {
    await renderRouter(routes(makeUser(['client'])), { initialUrl: '/' });

    expect(screen).toHavePathname('/client');
    expect(tabLabels()).toEqual(['Dashboard', 'Cases', 'Chat', 'Fees', 'More']);
    expect(screen.queryByText('Hearings')).toBeNull();
  });

  it('blocks a client from opening the advocate area', async () => {
    await renderRouter(routes(makeUser(['client'])), { initialUrl: '/advocate/cases' });
    expect(screen).toHavePathname('/welcome');
  });

  it('blocks signed-out users from deep links into a role area', async () => {
    await renderRouter(routes(null), { initialUrl: '/client/documents' });
    expect(screen).toHavePathname('/welcome');
  });
});
