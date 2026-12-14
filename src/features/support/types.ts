/**
 * Support tickets (Phase 16). Mirrors backend App\Services\SupportTickets\SupportTicketPayloads (the requester's view:
 * no internal notes, priority or assignee; the support side is only "support").
 */
export const TICKET_CATEGORIES = ['account', 'billing', 'technical', 'verification', 'ai', 'courts', 'other'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export const TICKET_STATUSES = ['open', 'assigned', 'in_progress', 'waiting_for_user', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export interface SupportOptions {
  categories: TicketCategory[];
  statuses: TicketStatus[];
  max_files: number;
  max_upload_mb: number;
  file_types: string[];
  reopen_days: number;
}

export interface TicketSummary {
  uuid: string;
  number: string;
  category: TicketCategory;
  subject: string;
  status: TicketStatus;
  created_at: string | null;
  last_activity_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface TicketAttachment {
  uuid: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  kind: 'image' | 'document';
}

export interface TicketMessage {
  uuid: string;
  author: 'you' | 'support';
  body: string;
  created_at: string | null;
  attachments: TicketAttachment[];
}

export interface TicketRating {
  score: number;
  comment: string | null;
  rated_at: string;
}

export interface TicketDetail extends TicketSummary {
  can_reply: boolean;
  can_reopen: boolean;
  reopen_until: string | null;
  can_rate: boolean;
  rating: TicketRating | null;
  messages: TicketMessage[];
}

export interface TicketInput {
  category: TicketCategory;
  subject: string;
  message: string;
}

/** Error codes of the ticket actions (translated as `support.errors.<code>`). */
export const SUPPORT_ERRORS = ['ticket_finished', 'ticket_not_finished', 'ticket_reopen_expired', 'ticket_already_rated'] as const;

export const DEFAULT_SUPPORT_OPTIONS: SupportOptions = {
  categories: [...TICKET_CATEGORIES],
  statuses: [...TICKET_STATUSES],
  max_files: 3,
  max_upload_mb: 10,
  file_types: [],
  reopen_days: 7,
};

export function ticketFinished(status: TicketStatus): boolean {
  return status === 'resolved' || status === 'closed';
}
