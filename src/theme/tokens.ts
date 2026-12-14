import raw from './tokens.json';
import { getActiveScheme } from './scheme';

/**
 * Design tokens for the mobile app (Phase 02; light / dark in Phase 15, D1).
 *
 * Values come from ./tokens.json, an identical copy of the web's
 * frontend/src/design/tokens.json (a test keeps the two in sync). Components
 * reference tokens only, never raw colours.
 *
 * `tokens.color` is live: each property returns the active scheme's value
 * (`color` for light, `colorDark` for dark, same keys), so reading it while
 * rendering always gives the current theme. Styles made at module level go
 * through `themedStyles()` (one sheet per scheme); the navigation tree is
 * re-mounted when the scheme changes (see ThemeProvider).
 */
const shadow = (s: { offsetY: number; blur: number; color: string; opacity: number }) => {
  const alpha = Math.round(s.opacity * 255)
    .toString(16)
    .padStart(2, '0');
  return `0px ${s.offsetY}px ${s.blur}px ${s.color}${alpha}`;
};

export type ColorToken = keyof typeof raw.color;
export type ColorPalette = Record<ColorToken, string>;

/** The fixed palettes (for tests and the config); components use `tokens.color`. */
export const palettes: Record<'light' | 'dark', ColorPalette> = {
  light: raw.color,
  dark: raw.colorDark,
};

const liveColor = {} as ColorPalette;
for (const key of Object.keys(raw.color) as ColorToken[]) {
  Object.defineProperty(liveColor, key, {
    enumerable: true,
    get: () => palettes[getActiveScheme()][key],
  });
}
Object.freeze(liveColor);

export const tokens = {
  palette: raw.palette,
  color: liveColor as Readonly<ColorPalette>,
  radius: raw.radius,
  space: raw.space,
  fontSize: raw.fontSize,
  lineHeight: raw.lineHeight,
  layout: raw.layout,
  iconSize: raw.iconSize,
  motion: raw.motion,
  breakpoint: raw.breakpoint,
  /** CSS-style box shadows (supported natively by React Native's `boxShadow`). */
  shadow: {
    card: shadow(raw.shadow.card),
    raised: shadow(raw.shadow.raised),
  },
} as const;
