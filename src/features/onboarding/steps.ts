/**
 * Onboarding (Phase 15, D6): the intro slides and coach-mark tips. The getting-started checklist was removed from the
 * app (owner rule 2026-12-16).
 */

// ── Replaying the intro from settings ─────────────────────────────────────

let replayRequested = false;
const listeners = new Set<() => void>();

export function requestIntroReplay(): void {
  replayRequested = true;
  for (const listener of listeners) listener();
}

export function consumeIntroReplay(): boolean {
  const requested = replayRequested;
  replayRequested = false;
  return requested;
}

export function onIntroReplay(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
