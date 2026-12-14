import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { SegmentedControl } from '@/components/ui';
import '@/lib/i18n';

const options = [
  { value: 'overview', label: 'Overview' },
  { value: 'members', label: 'Members (3)' },
  { value: 'roles', label: 'Roles' },
  { value: 'audit', label: 'Audit log' },
] as const;

const layout = (x: number, width: number) => ({ nativeEvent: { layout: { x, y: 0, width, height: 40 } } });
// The React Native Jest preset mocks ScrollView with a shared `scrollTo` jest.fn on its prototype.
const scrollTo = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } }).prototype.scrollTo;

beforeEach(() => scrollTo.mockClear());

describe('SegmentedControl', () => {
  it('scrolls a scrollable track so the selected option is in view', async () => {
    await render(<SegmentedControl label="Chamber sections" value="audit" options={[...options]} onChange={jest.fn()} scrollable testID="tabs" />);

    // Options laid out side by side; the track is 300 wide, the audit option ends at 470.
    await fireEvent(screen.getByRole('radio', { name: 'Overview' }), 'layout', layout(4, 100));
    await fireEvent(screen.getByRole('radio', { name: 'Members (3)' }), 'layout', layout(108, 120));
    await fireEvent(screen.getByRole('radio', { name: 'Roles' }), 'layout', layout(232, 80));
    await fireEvent(screen.getByRole('radio', { name: 'Audit log' }), 'layout', layout(316, 154));
    await fireEvent(screen.getByTestId('tabs'), 'layout', layout(0, 300));

    expect(scrollTo).toHaveBeenLastCalledWith({ x: 470 - 300 + 4, animated: false });
  });

  it('does not scroll when the selected option is already visible', async () => {
    await render(<SegmentedControl label="Chamber sections" value="overview" options={[...options]} onChange={jest.fn()} scrollable testID="tabs" />);
    await fireEvent(screen.getByRole('radio', { name: 'Overview' }), 'layout', layout(4, 100));
    await fireEvent(screen.getByTestId('tabs'), 'layout', layout(0, 300));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
