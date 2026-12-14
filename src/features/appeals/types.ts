/**
 * Moderation appeals (Phase 16): an advocate's or client's own appeals against a restriction (community or messaging) or the
 * removal of their own post or comment. Mirrors backend App\Http\Controllers\Api\V1\Community\AppealController (the decision
 * and its reason only; never the moderator or the reporter).
 */
export type AppealStatus = 'pending' | 'upheld' | 'overturned' | 'withdrawn';
export type AppealSubjectType = 'restriction' | 'action';
export type RestrictionKind = 'community' | 'messaging';

export interface AppealableRestriction {
  uuid: string;
  kind: RestrictionKind;
  reason: string | null;
  starts_at: string | null;
  ends_at: string | null;
  /** Uuid of my appeal that is still waiting, if any. */
  open_appeal: string | null;
}

export interface AppealableRemoval {
  uuid: string;
  content_type: 'post' | 'comment';
  content: string;
  title: string | null;
  reason: string | null;
  removed_at: string | null;
  open_appeal: string | null;
}

export interface Appealable {
  restrictions: AppealableRestriction[];
  removals: AppealableRemoval[];
}

export interface Appeal {
  uuid: string;
  status: AppealStatus;
  subject_type: AppealSubjectType;
  subject: string;
  restriction_kind: RestrictionKind | null;
  content_type: 'post' | 'comment' | null;
  statement: string;
  decision_reason: string | null;
  decided_at: string | null;
  withdrawn_at: string | null;
  created_at: string | null;
}

export const APPEAL_MIN_STATEMENT = 10;
export const APPEAL_MAX_STATEMENT = 2000;

/** Error codes of the appeal actions (translated as `appeals.errors.<code>`). */
export const APPEAL_ERRORS = ['appeal_rate_limited', 'appeal_duplicate', 'appeal_not_available', 'appeal_closed'] as const;
