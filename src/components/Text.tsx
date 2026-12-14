import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { scaled, useFontScale } from '@/lib/fontScale';
import { fontFamilyFor, scriptForLocale, type FontWeight } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';
import { themedStyles } from '@/theme/themedStyles';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'muted' | 'small' | 'caption';
export type TextTone = 'default' | 'muted' | 'primary' | 'success' | 'warning' | 'danger' | 'inverse';

const c = tokens.color;

const VARIANTS: Record<TextVariant, { size: number; line: number; weight: FontWeight; tone: TextTone }> = {
  display: { size: tokens.fontSize.xxl, line: tokens.lineHeight.xxl, weight: 'bold', tone: 'default' },
  title: { size: tokens.fontSize.xl, line: tokens.lineHeight.xl, weight: 'bold', tone: 'default' },
  heading: { size: tokens.fontSize.lg, line: tokens.lineHeight.lg, weight: 'semibold', tone: 'default' },
  body: { size: tokens.fontSize.md, line: tokens.lineHeight.md, weight: 'regular', tone: 'default' },
  label: { size: tokens.fontSize.sm, line: tokens.lineHeight.sm, weight: 'medium', tone: 'default' },
  muted: { size: tokens.fontSize.md, line: tokens.lineHeight.md, weight: 'regular', tone: 'muted' },
  small: { size: tokens.fontSize.sm, line: tokens.lineHeight.sm, weight: 'regular', tone: 'muted' },
  caption: { size: tokens.fontSize.xs, line: tokens.lineHeight.xs, weight: 'medium', tone: 'muted' },
};

const TONES = themedStyles<Record<TextTone, string>>(() => ({
  default: c.foreground,
  muted: c.muted,
  primary: c.primary,
  success: c.successStrong,
  warning: c.warningStrong,
  danger: c.dangerStrong,
  inverse: c.primaryForeground,
}));

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  weight?: FontWeight;
  tone?: TextTone;
}

/**
 * Typography primitive. Picks Inter for Latin locales and Noto Sans
 * Devanagari for Hindi, using weight-specific font families, at the text
 * size the person chose (Phase 14: Small / Default / Large / Extra Large).
 * A `fontSize` / `lineHeight` passed in `style` is scaled the same way.
 */
export function Text({ variant = 'body', weight, tone, style, ...props }: AppTextProps) {
  const { i18n } = useTranslation();
  const scale = useFontScale();
  const spec = VARIANTS[variant];
  const devanagari = scriptForLocale(i18n.language) === 'devanagari';

  const base: TextStyle = {
    fontFamily: fontFamilyFor(weight ?? spec.weight, i18n.language),
    fontSize: scaled(spec.size, scale),
    // Devanagari needs extra room for matras above and below the line.
    lineHeight: scaled(spec.line + (devanagari ? 4 : 0), scale),
    color: TONES[tone ?? spec.tone],
  };

  let override: TextStyle | undefined;
  if (scale !== 1 && style) {
    const flat = StyleSheet.flatten(style) as TextStyle | undefined;
    if (flat && (typeof flat.fontSize === 'number' || typeof flat.lineHeight === 'number')) {
      override = {
        ...(typeof flat.fontSize === 'number' ? { fontSize: scaled(flat.fontSize, scale) } : {}),
        ...(typeof flat.lineHeight === 'number' ? { lineHeight: scaled(flat.lineHeight, scale) } : {}),
      };
    }
  }

  return <RNText {...props} style={[styles.reset, base, style, override]} />;
}

const styles = themedStyles(() => StyleSheet.create({
  // flexShrink: text beside an icon or a badge in a row wraps instead of running out of the row
  // (Extra Large text, Hindi); in a column it changes nothing.
  reset: { includeFontPadding: false, flexShrink: 1 },
}));
