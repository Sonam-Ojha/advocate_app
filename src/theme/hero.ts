/**
 * Colours of the dark "hero" header (chat home): it stays dark in light and dark mode, so these
 * are fixed values rather than scheme tokens. Glass fills are white at low opacity over the dark base.
 */
export const hero = {
  base: '#141030',
  baseDeep: '#0C0A1E',
  glow: '#6542F5',
  glowSoft: '#9278FA',
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.72)',
  textFaint: 'rgba(255,255,255,0.42)',
  glass: 'rgba(255,255,255,0.12)',
  glassStrong: 'rgba(255,255,255,0.2)',
  glassBorder: 'rgba(255,255,255,0.14)',
  solid: '#FFFFFF',
  solidForeground: '#141030',
} as const;
