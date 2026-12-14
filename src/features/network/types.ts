/**
 * Advocate network and case referrals (Phase 13). Contract: docs/NETWORK_AND_FINANCE.md.
 * Identical copy of the web file (frontend/src/features/network/types.ts) — keep in sync.
 */
import type { CaseCategory } from '@/features/practice/types';

export type AdvocateAvailability = 'available' | 'limited' | 'unavailable';
export const AVAILABILITIES: AdvocateAvailability[] = ['available', 'limited', 'unavailable'];

export type ContactVisibility = 'hidden' | 'connections' | 'network';
export const CONTACT_VISIBILITIES: ContactVisibility[] = ['hidden', 'connections', 'network'];

export type ConnectionState = 'none' | 'pending_sent' | 'pending_received' | 'connected' | 'self';
export type ConnectionStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'removed';
export type ConnectionBox = 'connections' | 'received' | 'sent';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

/** What every advocate in the network shows: a search result, a connection, a referral party. */
export interface AdvocateCard {
  uuid: string;
  name: string;
  headline: string | null;
  city: string | null;
  state: string | null;
  practice_areas: CaseCategory[];
  courts: string[];
  practicing_since: number | null;
  experience_years: number | null;
  availability: AdvocateAvailability;
  /** Set by the platform only (professional verification); the badge shows only when `verified`. */
  verification: { status: VerificationStatus; verified: boolean };
  has_photo: boolean;
  /** Changes when the photo changes: use it as the cache key of the protected image. */
  photo_version: string | null;
  connection: { state: ConnectionState; uuid: string | null };
}

export interface AdvocateDetail extends AdvocateCard {
  about: string | null;
  availability_note: string | null;
  qualifications: string[];
  languages: string[];
  office_address: string | null;
  /** A detail the advocate does not share with this reader is null. */
  contact: { phone: string | null; email: string | null; phone_visibility: ContactVisibility; email_visibility: ContactVisibility };
}

/** The signed-in advocate's own profile, with the settings only they see. */
export interface OwnNetworkProfile extends AdvocateCard {
  is_listed: boolean;
  complete: boolean;
  about: string | null;
  availability_note: string | null;
  qualifications: string[];
  languages: string[];
  office_address: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  phone_visibility: ContactVisibility;
  email_visibility: ContactVisibility;
  account_phone: string | null;
  account_email: string | null;
}

export interface NetworkProfileInput {
  is_listed?: boolean;
  headline?: string | null;
  about?: string | null;
  city?: string | null;
  state?: string | null;
  practicing_since?: number | null;
  availability?: AdvocateAvailability;
  availability_note?: string | null;
  phone_visibility?: ContactVisibility;
  email_visibility?: ContactVisibility;
  contact_phone?: string | null;
  contact_email?: string | null;
  office_address?: string | null;
  practice_areas?: CaseCategory[];
  courts?: string[];
  qualifications?: string[];
  languages?: string[];
}

export interface ConnectionCounts {
  connections: number;
  received: number;
  sent: number;
}

export interface ReferralDashboard {
  received_pending: number;
  received_accepted: number;
  received_total: number;
  sent_pending: number;
  sent_accepted: number;
  sent_rejected: number;
  sent_total: number;
  completed: number;
}

export interface NetworkOverview {
  profile: { is_listed: boolean; complete: boolean };
  connections: ConnectionCounts;
  referrals: ReferralDashboard;
  options: { practice_areas: CaseCategory[]; availability: AdvocateAvailability[] };
}

export interface AdvocateSearchParams {
  q?: string;
  city?: string;
  state?: string;
  court?: string;
  practice_area?: CaseCategory | '';
  availability?: AdvocateAvailability | '';
  verified?: boolean;
  connected?: boolean;
  page?: number;
}

export interface Connection {
  uuid: string;
  status: ConnectionStatus;
  direction: 'sent' | 'received';
  message: string | null;
  requested_at: string | null;
  responded_at: string | null;
  advocate: AdvocateCard;
}

export type ReferralStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'completed';
export const REFERRAL_STATUSES: ReferralStatus[] = ['pending', 'accepted', 'rejected', 'withdrawn', 'completed'];
export type ReferralBox = 'received' | 'sent';

export type ReferralEventType =
  | 'created'
  | 'file_added'
  | 'file_removed'
  | 'viewed'
  | 'accepted'
  | 'rejected'
  | 'withdrawn'
  | 'completed'
  | 'file_downloaded';

export interface ReferralFile {
  uuid: string;
  title: string;
  extension: string;
  mime_type: string;
  size_bytes: number;
  /** Copied from the sender's case (true) or uploaded for this referral. */
  from_case: boolean;
  added_at: string | null;
}

export interface Referral {
  uuid: string;
  reference: string;
  direction: 'sent' | 'received';
  status: ReferralStatus;
  title: string;
  case_reference: string | null;
  court: string | null;
  case_type: CaseCategory;
  from: AdvocateCard;
  to: AdvocateCard;
  files_count: number;
  created_at: string | null;
  responded_at: string | null;
  closed_at: string | null;
}

export interface ReferralDetail extends Referral {
  description: string;
  consent: { confirmed: boolean; confirmed_at: string | null; note: string | null };
  response_note: string | null;
  /** Null while the reader may not open the documents (the recipient, before accepting). */
  files: ReferralFile[] | null;
  /** The sender's own case; the recipient never receives it. */
  linked_case: { uuid: string; title: string } | null;
  can: { respond: boolean; withdraw: boolean; complete: boolean; manage_files: boolean; open_files: boolean };
  events: { type: ReferralEventType; actor: string | null; by_me: boolean; at: string | null }[];
}

export interface ReferralInput {
  advocate: string;
  title: string;
  case_type: CaseCategory;
  description: string;
  case_reference?: string | null;
  court?: string | null;
  /** Must be true: the server refuses a referral without the client's consent. */
  consent_confirmed: boolean;
  consent_note?: string | null;
  /** A case of the selected practice, and documents of that case to copy. */
  case?: string | null;
  documents?: string[];
}
