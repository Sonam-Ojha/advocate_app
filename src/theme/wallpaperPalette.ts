/** Chat wallpaper palette: soft light and dark shades so both bubble colours read on top. */
export const WALLPAPER_SHADES = {
  mint: { light: '#DCF3E6', dark: '#10302A' },
  sky: { light: '#DDEBFB', dark: '#0F2236' },
  lavender: { light: '#E9E4FB', dark: '#211B3A' },
  peach: { light: '#FCE7DB', dark: '#36231A' },
  sand: { light: '#F4ECD9', dark: '#2D2819' },
  rose: { light: '#FAE1E9', dark: '#361B26' },
  slate: { light: '#E3E7EC', dark: '#1B222B' },
} as const;

/** Pattern strokes on a colour wallpaper, and the dim layer over a photo. */
export const WALLPAPER_INK = { light: 'rgba(15,23,42,0.08)', dark: 'rgba(255,255,255,0.08)' } as const;
export const WALLPAPER_DOODLE_INK = { light: 'rgba(15,23,42,0.12)', dark: 'rgba(255,255,255,0.1)' } as const;
export const WALLPAPER_DIM = 'rgba(0,0,0,0.32)';
