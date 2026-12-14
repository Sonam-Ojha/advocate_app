import { getActiveScheme, type ColorScheme } from './scheme';

/**
 * Module-level styles that follow the colour scheme (Phase 15, D1).
 *
 *   const styles = themedStyles(() => StyleSheet.create({ card: { backgroundColor: c.surface } }));
 *
 * The factory runs the first time a style is read in a scheme and the result is cached per
 * scheme, so `styles.card` keeps working unchanged and costs one property lookup.
 */
export function themedStyles<T extends object>(factory: () => T): T {
  const cache: Partial<Record<ColorScheme, T>> = {};
  const current = (): T => {
    const scheme = getActiveScheme();
    let sheet = cache[scheme];
    if (!sheet) {
      sheet = factory();
      cache[scheme] = sheet;
    }
    return sheet;
  };
  return new Proxy({} as T, {
    get: (_target, key) => Reflect.get(current(), key),
    has: (_target, key) => Reflect.has(current(), key),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_target, key) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(current(), key);
      return descriptor ? { ...descriptor, configurable: true } : undefined;
    },
  });
}
