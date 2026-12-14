/**
 * Client and case management API contract (Phase 05).
 * Keep in sync with backend App\Http\Resources\Practice\* and the web copy
 * (frontend/src/features/practice/types.ts).
 */
import type { ClientDocument } from '@/features/documents/types';

export const CASE_STATUSES = ['active', 'pending', 'closed'] as const;
export const CASE_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const CASE_CATEGORIES = [
  'civil',
  'criminal',
  'family',
  'constitutional',
  'revenue',
  'labour',
  'consumer',
  'tax',
  'arbitration',
  'other',
] as const;
export const CLIENT_SIDES = ['petitioner', 'respondent', 'other'] as const;
export const CLIENT_TYPES = ['individual', 'organization'] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];
export type CasePriority = (typeof CASE_PRIORITIES)[number];
export type CaseCategory = (typeof CASE_CATEGORIES)[number];
export type ClientSide = (typeof CLIENT_SIDES)[number];
export type ClientType = (typeof CLIENT_TYPES)[number];
export type PortalStatus = 'none' | 'invited' | 'expired' | 'linked';
export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';
export type NoteVisibility = 'private' | 'client';
export type ActivityType =
  | 'case_created'
  | 'case_updated'
  | 'status_changed'
  | 'priority_changed'
  | 'hearing_date_changed'
  | 'client_linked'
  | 'client_unlinked'
  | 'note_shared'
  | 'case_archived'
  | 'case_restored'
  | 'document_added'
  | 'document_shared'
  | 'hearing_scheduled'
  | 'hearing_held'
  | 'hearing_adjourned'
  | 'hearing_cancelled'
  | 'court_record_updated'
  | 'case_referred'
  | 'fee_recorded'
  | 'event';

export interface Pagination {
  page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export interface Invitation {
  uuid: string;
  status: InvitationStatus;
  phone: string | null;
  email: string | null;
  email_status: 'sent' | 'not_sent' | 'failed';
  sms_status: 'pending_provider' | 'not_sent';
  sent_at: string | null;
  expires_at: string | null;
  accepted_at: string | null;
  revoked_at: string | null;
}

export interface Client {
  uuid: string;
  type: ClientType;
  name: string;
  phone: string | null;
  alternate_phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  preferred_locale: string;
  internal_notes: string | null;
  archived: boolean;
  archived_at: string | null;
  advocate: { uuid: string; name: string } | null;
  portal: { status: PortalStatus; invitation: Invitation | null };
  cases_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface CaseAct {
  act: string;
  sections: string | null;
}

export interface CaseClientRef {
  uuid: string;
  name: string;
  phone: string | null;
  archived: boolean;
}

export interface LegalCase {
  uuid: string;
  title: string;
  case_number: string | null;
  cnr_number: string | null;
  filing_year: number | null;
  category: CaseCategory;
  case_type: string | null;
  court_name: string | null;
  court_location: string | null;
  judge_name: string | null;
  petitioner: string | null;
  respondent: string | null;
  opposing_advocate: string | null;
  client_side: ClientSide | null;
  status: CaseStatus;
  priority: CasePriority;
  filed_on: string | null;
  next_hearing_date: string | null;
  description: string | null;
  archived: boolean;
  archived_at: string | null;
  /** Responsible advocate. */
  advocate: { uuid: string; name: string } | null;
  /** Case team (detail only, Phase 08). */
  team?: { uuid: string; name: string; role: string }[];
  clients?: CaseClientRef[];
  acts?: CaseAct[];
  created_at: string | null;
  updated_at: string | null;
}

export interface ClientDetail {
  client: Client;
  cases: LegalCase[];
  invitations: Invitation[];
}

export interface CaseDetail {
  case: LegalCase;
  /**
   * documents: active documents this advocate can open (Phase 06); hearings: all hearings of the case,
   * tasks: open tasks the advocate can see (Phase 07). Optional for older payloads.
   */
  counts: { notes: number; timeline: number; documents: number; hearings?: number; tasks?: number };
}

export interface CaseNote {
  uuid: string;
  body: string;
  visibility: NoteVisibility;
  author: { name: string } | null;
  can_edit: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface CaseActivity {
  uuid: string;
  type: ActivityType;
  client_visible?: boolean;
  title: string | null;
  description: string | null;
  properties: Record<string, unknown>;
  actor: { name: string } | null;
  occurred_at: string | null;
}

/** A case as the client sees it (client portal). */
export interface ClientCase {
  uuid: string;
  title: string;
  case_number: string | null;
  cnr_number: string | null;
  filing_year: number | null;
  category: CaseCategory;
  case_type: string | null;
  court_name: string | null;
  court_location: string | null;
  judge_name: string | null;
  petitioner: string | null;
  respondent: string | null;
  opposing_advocate: string | null;
  client_side: ClientSide | null;
  status: CaseStatus;
  filed_on: string | null;
  next_hearing_date: string | null;
  advocate: { name: string; phone: string | null; email: string | null; practice: string | null } | null;
  acts?: CaseAct[];
  updated_at: string | null;
}

export interface ClientCaseDetail {
  case: ClientCase;
  notes: CaseNote[];
  timeline: CaseActivity[];
  /** Documents shared with this client on the case (Phase 06). */
  documents: ClientDocument[];
}

export interface InvitationPreview {
  status: InvitationStatus;
  client_name: string | null;
  advocate_name: string | null;
  practice_name: string | null;
  phone_hint: string | null;
  email_hint: string | null;
  expires_at: string | null;
}

export interface ClientInput {
  type: ClientType;
  name: string;
  phone: string | null;
  alternate_phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  preferred_locale: string;
  internal_notes: string | null;
}

export interface CaseInput {
  title: string;
  case_number: string | null;
  cnr_number: string | null;
  filing_year: number | null;
  category: CaseCategory;
  case_type: string | null;
  court_name: string | null;
  court_location: string | null;
  judge_name: string | null;
  petitioner: string | null;
  respondent: string | null;
  opposing_advocate: string | null;
  client_side: ClientSide | null;
  status: CaseStatus;
  priority: CasePriority;
  filed_on: string | null;
  next_hearing_date: string | null;
  description: string | null;
  client_ids: string[];
  acts: CaseAct[];
}
