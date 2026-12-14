/** Feedback and feature requests (Phase 16). Mirrors backend App\Services\Feedback\FeedbackPayloads::forUser. */
export const FEEDBACK_TYPES = ['bug', 'feature_request', 'improvement', 'other'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
export const FEEDBACK_CATEGORIES = ['general', 'cases', 'documents', 'hearings', 'ai', 'courts', 'billing', 'messaging', 'community', 'network', 'mobile_app', 'other'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export const FEEDBACK_STATUSES = ['new', 'under_review', 'planned', 'in_development', 'completed', 'rejected'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export interface FeedbackItem {
  uuid: string;
  type: FeedbackType;
  category: FeedbackCategory;
  title: string;
  description: string;
  status: FeedbackStatus;
  /** Merged into a similar request (the other person's item is never shown). */
  is_duplicate: boolean;
  admin_response: string | null;
  responded_at: string | null;
  status_changed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface FeedbackOptions {
  types: FeedbackType[];
  categories: FeedbackCategory[];
  statuses: FeedbackStatus[];
}

export interface FeedbackInput {
  type: FeedbackType;
  category: FeedbackCategory;
  title: string;
  description: string;
}
