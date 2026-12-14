/**
 * Highlighting for search results (Phase 15, D5): the client marks the parts of a title that match
 * the words typed (case-insensitive). Returns plain text pieces; the screen renders them as text
 * nodes (never markup).
 */
export interface TextPart {
  text: string;
  match: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightParts(text: string, query: string): TextPart[] {
  const words = [...new Set(query.trim().split(/\s+/).filter((word) => word.length > 0))].sort((a, b) => b.length - a.length);
  if (!text || words.length === 0) return [{ text, match: false }];
  const pattern = new RegExp(`(${words.map(escapeRegExp).join('|')})`, 'giu');
  const parts: TextPart[] = [];
  let last = 0;
  for (const found of text.matchAll(pattern)) {
    const start = found.index ?? 0;
    if (found[0].length === 0) continue;
    if (start > last) parts.push({ text: text.slice(last, start), match: false });
    parts.push({ text: found[0], match: true });
    last = start + found[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts.length > 0 ? parts : [{ text, match: false }];
}
