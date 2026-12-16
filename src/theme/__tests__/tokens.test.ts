import fs from 'node:fs';
import path from 'node:path';

import { fontFamilyFor, scriptForLocale } from '@/theme/fonts';
import { tokens } from '@/theme/tokens';

import raw from '../tokens.json';

describe('design tokens (mobile)', () => {
  it('is an identical copy of the web tokens (shared design system)', () => {
    const webPath = path.resolve(__dirname, '../../../../frontend/src/design/tokens.json');
    const web = JSON.parse(fs.readFileSync(webPath, 'utf8'));
    expect(raw).toEqual(web);
  });

  it('uses the owner-approved palette and radii', () => {
    expect(tokens.color.primary).toBe('#6542F5');
    expect(tokens.color.primaryHover).toBe('#5232D9');
    expect(tokens.color.sidebar).toBe('#1B1640');
    expect(tokens.color.background).toBe('#F8F8FA');
    expect(tokens.color.foreground).toBe('#17152E');
    expect(tokens.color.muted).toBe('#6B7280');
    expect(tokens.color.success).toBe('#16A34A');
    expect(tokens.color.warning).toBe('#F59E0B');
    expect(tokens.color.danger).toBe('#DC2626');
    expect(tokens.color.secondary).toBe('#9278FA');
    expect(tokens.color.lavender).toBe('#EDE9FE');
    expect(tokens.radius.card).toBe(16);
    expect(tokens.radius.control).toBe(8);
  });

  it('builds subtle box shadows from the shadow tokens', () => {
    expect(tokens.shadow.card).toBe('0px 4px 16px #1018280f');
    expect(tokens.shadow.raised).toBe('0px 8px 24px #10182814');
  });

  it('picks Inter for English and Noto Sans Devanagari for Hindi', () => {
    expect(scriptForLocale('en')).toBe('latin');
    expect(scriptForLocale('hi')).toBe('devanagari');
    expect(scriptForLocale('hi-IN')).toBe('devanagari');
    expect(fontFamilyFor('semibold', 'en')).toBe('Inter_600SemiBold');
    expect(fontFamilyFor('regular', 'hi')).toBe('NotoSansDevanagari_400Regular');
    expect(fontFamilyFor('bold', undefined)).toBe('Inter_700Bold');
  });
});
