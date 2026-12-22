/**
 * Phase 15 redesign pass: the shared loading / failure states every screen uses through
 * `QueryState` / `LoadState`, the "clear filters" action of a filtered empty list, and the brand on the signed-out screens.
 */
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { LoadState, loadErrorKind } from '@/components/ui/States';
import { AuthForm } from '@/features/auth/AuthForm';
import { ClearFiltersButton } from '@/features/practice/components';
import { ApiError } from '@/lib/api/client';
import '@/lib/i18n';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const inSafeArea = (node: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>;

describe('LoadState', () => {
  it('shows a skeleton while loading (announced once as loading)', async () => {
    await render(<LoadState isPending isError={false} onRetry={jest.fn()} skeleton="detail" />);
    expect(screen.getByTestId('query-loading')).toBeTruthy();
    expect(screen.getAllByLabelText('Loading').length).toBeGreaterThan(0);
  });

  it('renders nothing once there is nothing to say', async () => {
    await render(
      <View testID="host">
        <LoadState isPending={false} isError={false} onRetry={jest.fn()} />
      </View>,
    );
    expect(screen.getByTestId('host').children).toHaveLength(0);
  });

  it('classifies failures from the server answer', () => {
    expect(loadErrorKind(new ApiError('Network error', 0, 'network_error'))).toBe('offline');
    expect(loadErrorKind(new ApiError('Read-only', 402, 'subscription_read_only'))).toBe('subscription');
    expect(loadErrorKind(new ApiError('No', 403, 'permission_denied'))).toBe('permission');
    expect(loadErrorKind(new ApiError('Gone', 404, 'not_found'))).toBe('not_found');
    expect(loadErrorKind(new ApiError('Boom', 500, 'server_error'))).toBe('error');
    expect(loadErrorKind(new Error('x'))).toBe('error');
  });

  it('shows the permission state with the server message for a 403, without Retry', async () => {
    const error = new ApiError('Your role cannot see this practice.', 403, 'permission_denied');
    await render(<LoadState isPending={false} isError error={error} onRetry={jest.fn()} />);
    const state = within(screen.getByTestId('query-error'));
    expect(state.getByText('Not available to you')).toBeTruthy();
    expect(state.getByText('Your role cannot see this practice.')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('shows the subscription state for a 402 with the way to the plans', async () => {
    const error = new ApiError('Your account is read-only.', 402, 'subscription_read_only');
    await render(inSafeArea(<LoadState isPending={false} isError error={error} onRetry={jest.fn()} />));
    expect(screen.getByText('Not in your plan')).toBeTruthy();
    expect(screen.getByText('Your account is read-only.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'See plans' })).toBeTruthy();
  });

  it('offers Retry for other failures and says when the device is offline', async () => {
    const retry = jest.fn();
    const { rerender } = await render(<LoadState isPending={false} isError error={new ApiError('Server error', 500, 'server_error')} onRetry={retry} />);
    expect(screen.getByText('Server error')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);

    await rerender(<LoadState isPending={false} isError error={new ApiError('Network error', 0, 'network_error')} onRetry={retry} />);
    expect(screen.getByText('No connection')).toBeTruthy();
    // The low-level network message is not shown to the person.
    expect(screen.queryByText('Network error')).toBeNull();
  });

  it('does not offer Retry for something that no longer exists', async () => {
    await render(<LoadState isPending={false} isError error={new ApiError('Case not found.', 404, 'not_found')} onRetry={jest.fn()} />);
    expect(screen.getByText('Not found')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });
});

describe('filtered empty lists', () => {
  it('clears the filters from the empty state', async () => {
    const clear = jest.fn();
    await render(<ClearFiltersButton onPress={clear} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

describe('long labels wrap instead of overflowing', () => {
  it('lets text shrink inside rows and buttons stay within their container', async () => {
    await render(
      <View>
        <Text testID="text">A very long label</Text>
        <Button title="A very long button label" testID="button" />
      </View>,
    );
    expect(StyleSheet.flatten(screen.getByTestId('text').props.style)).toMatchObject({ flexShrink: 1 });
    expect(StyleSheet.flatten(screen.getByTestId('button').props.style)).toMatchObject({ maxWidth: '100%' });
  });
});

describe('signed-out screens', () => {
  it('show the configured brand above the form', async () => {
    await render(
      inSafeArea(
        <AuthForm title="Sign in" description="Welcome back." testID="auth">
          <Text>form</Text>
        </AuthForm>,
      ),
    );
    expect(within(screen.getByTestId('brand-mark')).getByText('LegalWorkspace')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Sign in' })).toBeTruthy();
  });
});
