import { getDeviceLayout } from '../deviceLayout';

describe('getDeviceLayout', () => {
  it.each([
    // [description, width, height, formFactor, landscape, navigation, columns]
    ['iPhone portrait', 393, 852, 'phone', false, 'bottom', 1],
    ['iPhone landscape', 852, 393, 'phone', true, 'sidebar', 2],
    ['small Android phone portrait', 360, 640, 'phone', false, 'bottom', 1],
    ['iPad portrait', 820, 1180, 'tablet', false, 'sidebar', 2],
    ['iPad landscape', 1180, 820, 'tablet', true, 'sidebar', 3],
    ['Android tablet portrait', 800, 1280, 'tablet', false, 'sidebar', 2],
    ['iPad Split View (narrow)', 320, 1180, 'phone', false, 'bottom', 1],
  ] as const)('%s', (_name, width, height, formFactor, landscape, navigation, columns) => {
    const layout = getDeviceLayout(width, height);
    expect(layout.formFactor).toBe(formFactor);
    expect(layout.isLandscape).toBe(landscape);
    expect(layout.navigation).toBe(navigation);
    expect(layout.columns).toBe(columns);
  });

  it('widens the content column on tablets', () => {
    expect(getDeviceLayout(820, 1180).contentMaxWidth).toBeGreaterThan(getDeviceLayout(393, 852).contentMaxWidth);
  });
});
