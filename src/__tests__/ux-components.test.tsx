import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, Text } from 'react-native';

import { BottomSheet, ConfirmDialog, ErrorState, SelectSheet, ToastProvider, useToast } from '@/components/ui';
import { BarChart, chartSummary, DonutChart } from '@/components/ui/Charts';
import { highlightParts } from '@/features/search/highlight';
import '@/lib/i18n';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const inSafeArea = (node: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{node}</SafeAreaProvider>;

function ToastButtons({ onRetry }: { onRetry: () => void }) {
  const toast = useToast();
  return (
    <>
      <Text onPress={() => toast.show({ message: 'Case saved.', tone: 'success' })}>save</Text>
      <Text onPress={() => toast.show({ message: 'Could not send.', tone: 'danger', action: { label: 'Retry', onPress: onRetry } })}>fail</Text>
    </>
  );
}

describe('toasts', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows, announces and hides a toast after a few seconds', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(
      <ToastProvider>
        <ToastButtons onRetry={jest.fn()} />
      </ToastProvider>,
    );
    expect(screen.queryByTestId('toast-host')).toBeNull();

    await fireEvent.press(screen.getByText('save'));
    expect(screen.getByTestId('toast-success')).toBeTruthy();
    expect(screen.getByText('Case saved.')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Case saved.');

    await act(() => jest.advanceTimersByTime(4500));
    expect(screen.queryByText('Case saved.')).toBeNull();
  });

  it('runs the action and can be dismissed', async () => {
    const retry = jest.fn();
    await render(
      <ToastProvider>
        <ToastButtons onRetry={retry} />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByText('fail'));
    expect(screen.getByTestId('toast-danger')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('toast-action'));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Could not send.')).toBeNull();

    await fireEvent.press(screen.getByText('fail'));
    await fireEvent.press(screen.getByTestId('toast-dismiss'));
    expect(screen.queryByText('Could not send.')).toBeNull();
  });
});

function SheetHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Text onPress={() => setOpen(true)}>open-sheet</Text>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Pick a case" description="Recent cases">
        <Text>sheet-body</Text>
      </BottomSheet>
    </>
  );
}

describe('bottom sheet', () => {
  it('opens with a title and closes from the close button and the backdrop', async () => {
    await render(inSafeArea(<SheetHarness />));
    expect(screen.queryByText('sheet-body')).toBeNull();

    await fireEvent.press(screen.getByText('open-sheet'));
    expect(screen.getByText('Pick a case')).toBeTruthy();
    expect(screen.getByText('sheet-body')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bottom-sheet-close'));
    expect(screen.queryByText('sheet-body')).toBeNull();

    await fireEvent.press(screen.getByText('open-sheet'));
    // The panel is modal for screen readers (they use the close button); a tap on the backdrop closes it too.
    await fireEvent.press(screen.getByTestId('bottom-sheet-backdrop', { includeHiddenElements: true }));
    expect(screen.queryByText('sheet-body')).toBeNull();
  });
});

describe('confirm dialog', () => {
  it('confirms or cancels', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(<ConfirmDialog visible title="Reset layout?" message="Widgets go back to the default." confirmLabel="Reset" destructive onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByText('Reset layout?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-dialog-confirm'));
    await fireEvent.press(screen.getByTestId('confirm-dialog-cancel'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

function SelectHarness() {
  const [value, setValue] = useState<'a' | 'b' | null>(null);
  return (
    <>
      <SelectSheet
        label="Status"
        value={value}
        options={[
          { value: 'a', label: 'Listed' },
          { value: 'b', label: 'Adjourned' },
        ]}
        onChange={setValue}
        testID="status"
      />
      <Text>{`value:${value ?? 'none'}`}</Text>
    </>
  );
}

describe('select sheet', () => {
  it('picks an option from the sheet', async () => {
    await render(inSafeArea(<SelectHarness />));
    await fireEvent.press(screen.getByTestId('status'));
    await fireEvent.press(screen.getByTestId('status-option-b'));
    expect(screen.getByText('value:b')).toBeTruthy();
  });
});

describe('states and charts', () => {
  it('shows an error state with retry', async () => {
    const retry = jest.fn();
    await render(<ErrorState onRetry={retry} />);
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('error-state-retry'));
    expect(retry).toHaveBeenCalled();
  });

  it('describes charts for screen readers', async () => {
    const data = [
      { key: 'in', label: 'Received', value: 1200 },
      { key: 'out', label: 'Expenses', value: 300 },
    ];
    expect(chartSummary('This month', data)).toContain('Received');
    expect(chartSummary('This month', data)).toContain('1200');
    await render(
      <>
        <BarChart title="This month" data={data} />
        <DonutChart title="Cases" data={[]} />
      </>,
    );
    expect(screen.getByTestId('bar-chart').props.accessibilityLabel).toContain('Expenses');
    expect(screen.getByTestId('donut-chart').props.accessibilityLabel).toContain('No figures yet.');
  });
});

describe('search highlighting', () => {
  it('marks every typed word, case-insensitively, as plain text parts', () => {
    expect(highlightParts('Sharma v. State of UP', 'sharma state')).toEqual([
      { text: 'Sharma', match: true },
      { text: ' v. ', match: false },
      { text: 'State', match: true },
      { text: ' of UP', match: false },
    ]);
    expect(highlightParts('a+b (c)', '(c)')).toEqual([
      { text: 'a+b ', match: false },
      { text: '(c)', match: true },
    ]);
    expect(highlightParts('No match', 'zzz')).toEqual([{ text: 'No match', match: false }]);
  });
});
