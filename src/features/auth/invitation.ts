/**
 * Phase 18 (KNOWN_ISSUES #186): the token of a client invitation, from a pasted link (`…/invite/{token}` or
 * `…/client/invitations/{token}`) or the bare token. Returns null when it does not look like one (the server still checks it:
 * open, not expired, not used, and the email or mobile number it was sent to).
 */
export function invitationTokenFrom(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  if (text === '') return null;
  const fromLink = /\/(?:invite|invitations)\/([A-Za-z0-9]+)(?:[/?#]|$)/.exec(text);
  const token = fromLink ? fromLink[1] : text;
  return /^[A-Za-z0-9]{20,128}$/.test(token) ? token : null;
}
