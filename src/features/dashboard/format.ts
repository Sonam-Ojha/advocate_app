/** Intl locale for an app language ("hi" → "hi-IN"); dates follow Indian conventions. Same as the web helper. */
export function intlLocale(language: string | undefined): string {
  return `${(language ?? 'en').split('-')[0]}-IN`;
}

/** "Tuesday, 8 December" in the UI language. */
export function formatToday(language: string | undefined, now: Date = new Date()): string {
  return new Intl.DateTimeFormat(intlLocale(language), { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
}

/** "8 Dec 2026, 2:09 pm" in the UI language; empty for a missing date. */
export function formatDateTime(iso: string | null, language: string | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(intlLocale(language), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}
