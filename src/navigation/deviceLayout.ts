import { useWindowDimensions } from 'react-native';

export type FormFactor = 'phone' | 'tablet';
export type NavigationStyle = 'bottom' | 'sidebar';

export interface DeviceLayout {
  width: number;
  height: number;
  formFactor: FormFactor;
  isTablet: boolean;
  isLandscape: boolean;
  /** Bottom tab bar on portrait phones; side rail on tablets and landscape. */
  navigation: NavigationStyle;
  /** Suggested number of content columns for grids/lists. */
  columns: 1 | 2 | 3;
  /** Max readable content width; content is centred beyond this. */
  contentMaxWidth: number;
}

/** Smallest-width breakpoint used by Android (sw600dp) and iPad detection. */
export const TABLET_MIN_SHORT_SIDE = 600;

/**
 * Pure layout decision, driven by the current window size (not the device
 * model), so it also adapts to iPad Split View, Android multi-window and
 * rotation.
 */
export function getDeviceLayout(width: number, height: number): DeviceLayout {
  const isTablet = Math.min(width, height) >= TABLET_MIN_SHORT_SIDE;
  const isLandscape = width > height;
  const navigation: NavigationStyle = isTablet || isLandscape ? 'sidebar' : 'bottom';
  const columns: 1 | 2 | 3 = width >= 1024 ? 3 : width >= 600 ? 2 : 1;

  return {
    width,
    height,
    formFactor: isTablet ? 'tablet' : 'phone',
    isTablet,
    isLandscape,
    navigation,
    columns,
    contentMaxWidth: isTablet ? 960 : 640,
  };
}

export function useDeviceLayout(): DeviceLayout {
  const { width, height } = useWindowDimensions();
  return getDeviceLayout(width, height);
}
