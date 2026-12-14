import { fireEvent, render, screen } from '@testing-library/react-native';
import { Plus } from 'lucide-react-native';
import { act } from 'react';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { Badge, Button, Card, EmptyState, Notice, TextField } from '@/components/ui';
import i18n from '@/lib/i18n';
import { tokens } from '@/theme/tokens';

const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) ?? {};

describe('mobile UI components', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('Text uses Inter in English', async () => {
    await render(<Text weight="bold">Hello</Text>);
    expect(flat(screen.getByText('Hello')).fontFamily).toBe('Inter_700Bold');
  });

  it('Text uses Noto Sans Devanagari in Hindi', async () => {
    await act(() => i18n.changeLanguage('hi'));
    await render(<Text>नमस्ते</Text>);
    expect(flat(screen.getByText('नमस्ते')).fontFamily).toBe('NotoSansDevanagari_400Regular');
  });

  it('Button calls onPress', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" icon={Plus} onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('Button is disabled and busy while loading', async () => {
    const onPress = jest.fn();
    await render(<Button title="Saving" loading onPress={onPress} />);
    const busy = screen.getByRole('button', { name: 'Saving' });
    expect(busy).toBeDisabled();
    expect(busy.props.accessibilityState).toMatchObject({ busy: true });
    fireEvent.press(busy);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('Card uses the 16px card radius', async () => {
    await render(<Card testID="card" />);
    expect(flat(screen.getByTestId('card')).borderRadius).toBe(tokens.radius.card);
  });

  it('Badge, Notice and EmptyState render their content', async () => {
    await render(
      <>
        <Badge label="OK" tone="success" testID="badge" />
        <Notice tone="danger" message="Unreachable" testID="notice" />
        <EmptyState icon={Plus} title="Nothing yet" description="Later" />
      </>,
    );
    expect(screen.getByTestId('badge')).toHaveTextContent('OK');
    expect(flat(screen.getByTestId('badge')).color).toBe(tokens.color.successStrong);
    expect(screen.getByRole('alert')).toHaveTextContent('Unreachable');
    expect(screen.getByText('Nothing yet')).toBeTruthy();
  });

  it('TextField is labelled and shows errors', async () => {
    await render(<TextField label="Mobile number" hint="10 digits" error="Required" />);
    const input = screen.getByLabelText('Mobile number');
    expect(input.props.accessibilityHint).toBe('Required');
    expect(flat(input).borderRadius).toBe(tokens.radius.control);
    expect(screen.getByText('Required')).toBeTruthy();
  });
});
