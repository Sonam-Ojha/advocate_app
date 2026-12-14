import type { Href } from 'expo-router';

/**
 * Where to go once a sign-in on the auth screens completes (default: the role area). Set just before `signIn()`; the auth
 * layout takes it once. Phase 18: an invited client whose invitation waits for email verification lands on that step.
 */
let pending: Href | null = null;

export function setAfterSignIn(href: Href | null): void {
  pending = href;
}

export function takeAfterSignIn(): Href | null {
  const href = pending;
  pending = null;
  return href;
}
