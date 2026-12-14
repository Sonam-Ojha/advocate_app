/**
 * Messaging and groups API contract (Phase 14). Keep in sync with backend
 * App\Services\Messaging\ChatPayloads, the controllers in Api\V1\Chat and
 * docs/MESSAGING_AND_COMMUNITY.md (the website keeps its own copy).
 */
import type { PickedFile } from '@/features/documents/types';
import type { Paginated } from '@/features/practice/types';

export const INBOX_FILTERS = ['all', 'unread', 'direct', 'case', 'group', 'archived'] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

export type ConversationType = 'direct' | 'case' | 'group';
export type PersonRole = 'advocate' | 'client' | 'other';
export type MemberRole = 'owner' | 'admin' | 'member';
export type MessageType = 'text' | 'file' | 'voice' | 'system';
export type MessageStatus = 'sent' | 'delivered' | 'read';
export type AttachmentKind = 'image' | 'document' | 'audio';
export type MuteChoice = '8h' | '1w' | 'always';
export type GroupVisibility = 'public' | 'private';
export type GroupPosting = 'everyone' | 'admins';
export type LastSeenVisibility = 'everyone' | 'contacts' | 'nobody';

/** System message kinds written by the server (translated on the device, `chat.system.<kind>`). */
export const SYSTEM_KINDS = [
  'group_created',
  'group_renamed',
  'member_joined',
  'member_added',
  'member_left',
  'member_removed',
  'admin_added',
  'admin_removed',
  'owner_changed',
] as const;

export const REPORT_REASONS = ['spam', 'harassment', 'confidential', 'misinformation', 'inappropriate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportSubject = 'message' | 'post' | 'comment' | 'user' | 'group';

export interface Presence {
  online: boolean;
  last_seen_at: string | null;
}

export interface ChatPerson {
  uuid: string;
  name: string;
  initials: string;
  role: PersonRole;
  /** Null when either person hides their last seen, or for oneself. */
  presence: Presence | null;
}

export interface ChatContact extends ChatPerson {
  relation: 'client' | 'connection' | 'chamber' | 'advocate';
}

export interface GroupSummary {
  visibility: GroupVisibility | null;
  posting: GroupPosting | null;
  join_approval: boolean;
  description: string | null;
  my_role: MemberRole | null;
  member_count: number;
  has_photo: boolean;
  photo_version: number | null;
  chamber: { uuid: string; name: string } | null;
  status: string | null;
}

export interface SystemInfo {
  kind: string;
  params: Record<string, unknown>;
}

export interface MessagePreview {
  uuid: string;
  type: MessageType;
  text: string | null;
  deleted: boolean;
  mine: boolean;
  sender_name: string | null;
  attachment_kind: AttachmentKind | null;
  system: SystemInfo | null;
  created_at: string | null;
}

export interface Conversation {
  uuid: string;
  type: ConversationType;
  title: string;
  initials: string;
  other: ChatPerson | null;
  case: { uuid: string; title: string; case_number: string | null } | null;
  group: GroupSummary | null;
  unread_count: number;
  muted: boolean;
  muted_until: string | null;
  archived: boolean;
  pinned: boolean;
  last_message: MessagePreview | null;
  last_message_at: string | null;
  closed: boolean;
  created_at: string | null;
}

export interface ConversationMember extends ChatPerson {
  member_role: MemberRole;
}

export interface ConversationDetail extends Conversation {
  members: ConversationMember[];
  pinned_messages: Message[];
  can: { send: boolean; manage: boolean; pin: boolean };
  blocked: boolean;
}

export interface Attachment {
  uuid: string;
  kind: AttachmentKind;
  name: string;
  extension: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  duration_seconds: number | null;
}

export interface Reaction {
  emoji: string;
  count: number;
  users: string[];
}

export interface ReplyRef {
  uuid: string;
  sender_name: string | null;
  text: string | null;
  deleted: boolean;
  attachment_kind: AttachmentKind | null;
}

export interface Message {
  uuid: string;
  /** Only on the sender's own messages. */
  client_message_id: string | null;
  type: MessageType;
  body: string | null;
  deleted: boolean;
  edited: boolean;
  forwarded: boolean;
  announcement: boolean;
  pinned: boolean;
  system: SystemInfo | null;
  sender: ChatPerson | null;
  reply_to: ReplyRef | null;
  attachments: Attachment[];
  reactions: Reaction[];
  /** Ticks: only on the reader's own messages. */
  status: MessageStatus | null;
  created_at: string | null;
  edited_at: string | null;
}

export interface MessagePage {
  items: Message[];
  has_more: boolean;
  receipts: { read: string | null; delivered: string | null } | null;
}

export interface UnreadCounts {
  conversations: number;
  messages: number;
}

export type InboxPage = Paginated<Conversation> & { unread: UnreadCounts };

export interface ChatLimits {
  max_files: number;
  max_upload_mb: number;
  max_length: number;
  edit_minutes: number;
  voice_max_seconds: number;
  types: string[];
}

export interface ChatSettings {
  last_seen_visibility: LastSeenVisibility;
  read_receipts: boolean;
  reactions: string[];
  limits: ChatLimits;
}

export interface BlockedPerson extends ChatPerson {
  blocked_at: string | null;
}

export interface PublicGroup extends GroupSummary {
  uuid: string;
  name: string;
  initials: string;
  created_at: string | null;
  my_status: 'member' | 'invited' | 'requested' | 'none';
}

export interface GroupRequest {
  uuid: string;
  type: 'invite' | 'join';
  message: string | null;
  user: ChatPerson;
  created_at: string | null;
}

export interface GroupInvitation {
  uuid: string;
  group: PublicGroup;
  invited_by: ChatPerson | null;
  created_at: string | null;
}

export interface MediaItem extends Attachment {
  message: string | null;
  sender_name: string | null;
  created_at: string | null;
}

export interface SearchHit {
  message: MessagePreview;
  conversation: { uuid: string; type: ConversationType; title: string | null };
}

export interface GroupInput {
  name: string;
  description?: string | null;
  visibility: GroupVisibility;
  join_approval?: boolean;
  posting?: GroupPosting;
  chamber?: string | null;
  members?: string[];
}

/** A message waiting in the in-memory queue (D9): never written to device storage. */
export interface PendingMessage {
  client_message_id: string;
  conversation: string;
  body: string;
  reply_to: ReplyRef | null;
  files: PickedFile[];
  voice: { duration: number } | null;
  state: 'queued' | 'sending' | 'failed';
  error: string | null;
  created_at: string;
}
