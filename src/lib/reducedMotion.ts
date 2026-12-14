/**
 * "Reduce motion" from the system accessibility settings (Phase 15). Animations of the shared
 * components (toasts, bottom sheets, skeletons) are skipped when it is on.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        if (active) setReduced(Boolean(value));
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value: boolean) => setReduced(Boolean(value)));
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);
  return reduced;
}
