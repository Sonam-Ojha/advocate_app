import { act, render, screen } from '@testing-library/react-native';

import { AnimatedSplash } from '@/features/branding/AnimatedSplash';
import '@/lib/i18n';

describe('AnimatedSplash', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows the brand, then fades out and reports that it is done', async () => {
    const onDone = jest.fn();
    await render(<AnimatedSplash onDone={onDone} />);

    expect(screen.getByTestId('animated-splash')).toBeTruthy();
    expect(screen.getByText('LegalWorkspace')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
