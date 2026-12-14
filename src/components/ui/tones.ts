import { themedStyles } from '@/theme/themedStyles';
import { tokens } from '@/theme/tokens';

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'accent';

const c = tokens.color;

/** Soft background + AA-contrast foreground per tone (shared by Badge, IconTile, Notice). */
export const softTone = themedStyles<Record<Tone, { background: string; foreground: string }>>(() => ({
  neutral: { background: c.surfaceMuted, foreground: c.muted },
  primary: { background: c.primarySoft, foreground: c.primary },
  success: { background: c.successSoft, foreground: c.successStrong },
  warning: { background: c.warningSoft, foreground: c.warningStrong },
  danger: { background: c.dangerSoft, foreground: c.dangerStrong },
  accent: { background: c.accentSoft, foreground: c.accentStrong },
}));
