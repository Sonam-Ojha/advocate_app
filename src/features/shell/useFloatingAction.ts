/**
 * A list screen's floating action (owner request 2026-12-17): registered while the screen is focused, at the place the
 * Legal AI button has on the home screen. Icon and label at the top of the list and while scrolling up, the icon alone
 * while scrolling down. Returns the `onScroll` handler to pass to the screen's scroll view.
 */
import { useFocusEffect } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { clearScreenAction, setScreenAction } from './fab';

export function useFloatingAction({
  key,
  label,
  icon,
  onPress,
  testID,
  enabled = true,
}: {
  key: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  testID?: string;
  enabled?: boolean;
}): (event: NativeSyntheticEvent<NativeScrollEvent>) => void {
  const [extended, setExtended] = useState(true);
  const lastY = useRef(0);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    const delta = y - lastY.current;
    lastY.current = y;
    if (y <= 24) setExtended(true);
    else if (delta > 6) setExtended(false);
    else if (delta < -6) setExtended(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        clearScreenAction(key);
        return undefined;
      }
      setScreenAction({ key, label, icon, onPress, extended, testID });
      return () => clearScreenAction(key);
    }, [enabled, extended, icon, key, label, onPress, testID]),
  );

  return onScroll;
}
