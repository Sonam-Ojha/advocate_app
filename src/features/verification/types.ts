/**
 * The advocate's own verification (Phase 16). Mirrors backend VerificationController::state and
 * App\Services\People\PeoplePayloads::verificationRequest. Verification is manual: the platform team checks the documents by
 * hand; nothing is checked automatically against a Bar Council roll.
 */
import type { AdvocateVerificationStatus } from '@/features/auth/types';

export const DOCUMENT_KINDS = ['enrollment_certificate', 'bar_id_card', 'practice_certificate', 'other'] as const;
export type VerificationDocumentKind = (typeof DOCUMENT_KINDS)[number];
export type VerificationRequestStatus = 'submitted' | 'needs_info' | 'approved' | 'rejected' | 'cancelled';

export interface VerificationDocument {
  uuid: string;
  kind: VerificationDocumentKind;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string | null;
}

export interface VerificationRequest {
  uuid: string;
  method: 'manual';
  status: VerificationRequestStatus;
  bar_council: string;
  enrollment_number: string;
  enrollment_date: string | null;
  name_on_roll: string;
  note: string | null;
  /** What the reviewer asked for (status `needs_info`). */
  info_request: string | null;
  info_requested_at: string | null;
  decision_reason: string | null;
  decided_at: string | null;
  cancelled_at: string | null;
  reverification: { reason: string | null; required_at: string } | null;
  submitted_at: string | null;
  documents: VerificationDocument[];
}

export interface VerificationState {
  method: 'manual';
  status: AdvocateVerificationStatus;
  profile: { enrollment_number: string | null; bar_council: string | null };
  current: VerificationRequest | null;
  can_submit: boolean;
  history: VerificationRequest[];
  limits: { max_documents: number; max_file_mb: number; types: string[] };
  document_kinds: VerificationDocumentKind[];
}

export interface VerificationInput {
  bar_council: string;
  enrollment_number: string;
  enrollment_date: string;
  name_on_roll: string;
  note: string;
}

/** A picked file with the kind of document it is. */
export interface VerificationUpload<F> {
  file: F;
  kind: VerificationDocumentKind;
}

/** Error codes of the verification actions (translated as `verification.errors.<code>`). */
export const VERIFICATION_ERRORS = ['already_verified', 'verification_open', 'not_awaiting_info', 'too_many_documents', 'verification_closed', 'no_open_request'] as const;

export function isOpenRequest(request: VerificationRequest | null): boolean {
  return request !== null && (request.status === 'submitted' || request.status === 'needs_info');
}
