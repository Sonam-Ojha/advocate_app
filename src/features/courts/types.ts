/**
 * Court tracker API contract (Phase 12, docs/COURT_TRACKER.md).
 * Copy of the web file (frontend/src/features/courts/types.ts) — keep in sync.
 * No admin types: the Super Admin console is web-only.
 */

/** Where a record came from. Shown on every record: official court data is never mixed up with what people typed. */
export type CourtDataSource = 'official' | 'sandbox' | 'manual' | 'community';

export type CourtType = 'supreme_court' | 'high_court' | 'district_court' | 'tribunal' | 'consumer_forum' | 'other';
export const COURT_TYPES: CourtType[] = ['supreme_court', 'high_court', 'district_court', 'tribunal', 'consumer_forum', 'other'];

export type CourtroomStatus = 'in_progress' | 'break' | 'risen' | 'not_sitting';
export const COURTROOM_STATUSES: CourtroomStatus[] = ['in_progress', 'break', 'risen', 'not_sitting'];

/** Where a listed matter stands against the room's current report. */
export type BoardPosition = 'now' | 'approaching' | 'waiting' | 'passed' | 'unknown';

export type ReportingState = 'allowed' | 'blocked' | 'approval_required';

export interface SourceInfo {
  source: CourtDataSource;
  provider: string | null;
  provider_label: string | null;
}

export interface PersonRef {
  uuid: string;
  name: string;
}

export interface CaseRef {
  uuid: string;
  title: string;
  case_number: string | null;
}

export interface Court {
  uuid: string;
  name: string;
  type: CourtType;
  city: string | null;
  state: string | null;
  is_active: boolean;
  courtrooms?: CourtroomRef[];
}

export interface CourtroomRef {
  uuid: string;
  name: string;
  judge_name: string | null;
  is_active: boolean;
}

export interface Courtroom extends CourtroomRef {
  court: Court;
}

export interface CourtroomUpdate extends SourceInfo {
  uuid: string;
  status: CourtroomStatus;
  item_number: number | null;
  case_reference: string | null;
  note: string | null;
  reported_by: PersonRef | null;
  reported_at: string | null;
  /** Older than the "stale" limit: may be out of date. */
  stale: boolean;
}

export interface BoardItem {
  uuid: string;
  item_number: number;
  case: CaseRef;
  state: BoardPosition;
  ahead: number | null;
}

export interface BoardRoom extends Courtroom {
  current: CourtroomUpdate | null;
  /** The reader's own matters listed in this room today (never anyone else's). */
  my_items: BoardItem[];
}

export interface BoardData {
  date: string;
  court: Court | null;
  rooms: BoardRoom[];
}

export interface RoomData {
  date: string;
  room: BoardRoom;
  history: CourtroomUpdate[];
}

export interface ReportInput {
  status: CourtroomStatus;
  item_number?: number | null;
  case_reference?: string | null;
  note?: string | null;
}

export interface CauseListItem extends SourceInfo {
  uuid: string;
  list_date: string;
  item_number: number;
  notes: string | null;
  case: CaseRef;
  courtroom: Courtroom;
  added_by: PersonRef | null;
  updated_at: string | null;
  /** Only on today's entries. */
  current?: CourtroomUpdate | null;
  state?: BoardPosition;
  ahead?: number | null;
}

export interface CauseListData {
  from: string;
  to: string;
  today: string;
  items: CauseListItem[];
}

export interface CauseListInput {
  courtroom: string;
  list_date: string;
  item_number: number;
  notes?: string | null;
}

export interface ProviderRef {
  key: string;
  label: string;
  source: CourtDataSource;
}

export interface OfficialServices {
  cnr_search_url: string | null;
  high_court_url: string | null;
  cause_list_url: string | null;
  sms_number: string | null;
  sms_prefix: string | null;
}

export interface CourtStatus {
  today: string;
  timezone: string;
  /** null = no court data provider: court data is entered by hand. */
  provider: ProviderRef | null;
  reporting: { mode: 'all' | 'approved'; state: ReportingState };
  approaching_items: number;
  stale_minutes: number;
  official: OfficialServices;
}

export interface CourtTracking extends SourceInfo {
  court_status: string | null;
  stage: string | null;
  filing_number: string | null;
  registration_number: string | null;
  court_and_judge: string | null;
  first_hearing_date: string | null;
  next_hearing_date: string | null;
  decision_date: string | null;
  disposal_nature: string | null;
  synced_at: string | null;
  last_sync_error: string | null;
  updated_by: PersonRef | null;
  updated_at: string | null;
}

export const TRACKING_TEXT_FIELDS = ['court_status', 'stage', 'registration_number', 'filing_number', 'court_and_judge', 'disposal_nature'] as const;
export const TRACKING_DATE_FIELDS = ['first_hearing_date', 'next_hearing_date', 'decision_date'] as const;
export type TrackingField = (typeof TRACKING_TEXT_FIELDS)[number] | (typeof TRACKING_DATE_FIELDS)[number];
export type TrackingInput = Partial<Record<TrackingField, string | null>>;

export type CourtEntryKind = 'hearing' | 'order';

export interface CourtEntry extends SourceInfo {
  uuid: string;
  kind: CourtEntryKind;
  entry_date: string;
  title: string | null;
  details: string | null;
  next_date: string | null;
  judge: string | null;
  order_url: string | null;
  document: { uuid: string; title: string } | null;
  /** False for entries that came from a court data provider. */
  editable: boolean;
  added_by: PersonRef | null;
  updated_at: string | null;
}

export interface CourtEntryInput {
  kind?: CourtEntryKind;
  entry_date?: string;
  title?: string | null;
  details?: string | null;
  next_date?: string | null;
  judge?: string | null;
  order_url?: string | null;
}

export interface CaseCourtRecord {
  case: CaseRef & { cnr_number: string | null; court_name: string | null; archived: boolean; next_hearing_date: string | null };
  tracking: CourtTracking | null;
  /** null when the court record has no next date; false = the court's next date is not in the diary yet. */
  next_date_in_diary: boolean | null;
  hearings: CourtEntry[];
  orders: CourtEntry[];
  cause_list: CauseListItem[];
  provider: ProviderRef | null;
  can_refresh: boolean;
  can_manage: boolean;
}

/** Dashboard widget `court_tracker` (ready). */
export interface CourtTrackerWidgetData {
  date: string;
  listed_today: number;
  rooms_reporting_today: number;
  reporting_state: ReportingState;
  items: CauseListItem[];
}
