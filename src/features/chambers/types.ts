/**
 * Practices, chambers, members, roles, invitations, assignment and the chamber
 * dashboard / audit log (Phase 08). Keep in sync with docs/CHAMBERS.md, backend
 * App\Enums\MembershipRole / ChamberPermission and the web copy
 * (frontend/src/features/chambers/types.ts).
 */
import type { Pagination } from '@/features/practice/types';

export const CHAMBER_PERMISSIONS = [
  'practice.view_all',
  'cases.manage',
  'work.assign',
  'hearings.manage',
  'documents.upload',
  'documents.share',
  'documents.restricted',
  'members.invite',
  'members.manage',
  'chamber.statistics',
  'audit.view',
  'reminders.settings',
  // Phase 13: client fees, payments, income and expenses.
  'finances.view',
  'finances.manage',
] as const;
export type ChamberPermission = (typeof CHAMBER_PERMISSIONS)[number];

export const MEMBERSHIP_ROLES = ['owner', 'admin', 'senior_advocate', 'advocate', 'junior_advocate', 'staff'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
/** Roles a member can be given (the owner is the creator; `admin` stays for existing firms). */
export const ASSIGNABLE_ROLES = ['senior_advocate', 'advocate', 'junior_advocate', 'staff'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export type PracticeType = 'individual_practice' | 'chamber' | 'law_firm';

export interface Practice {
  uuid: string;
  name: string;
  type: PracticeType;
  role: MembershipRole;
  permissions: string[];
  is_default: boolean;
  members: number;
}

export interface PracticesData {
  items: Practice[];
  /** uuid of the practice used when no X-Practice header is sent. */
  default: string;
}

export interface UserRef {
  uuid: string;
  name: string;
}

export interface Chamber {
  uuid: string;
  name: string;
  description: string | null;
  city: string | null;
  court: string | null;
  email: string | null;
  phone: string | null;
  owner: UserRef;
  /** The caller's role and effective permissions in this chamber. */
  role: MembershipRole;
  permissions: string[];
  counts: { members: number; pending_invitations: number };
  created_at: string | null;
}

export interface ChamberInput {
  name: string;
  description: string | null;
  city: string | null;
  court: string | null;
  email: string | null;
  phone: string | null;
}

export interface Member {
  /** The member's user uuid. */
  uuid: string;
  name: string;
  role: MembershipRole;
  permissions: string[];
  custom_permissions: boolean;
  is_owner: boolean;
  me: boolean;
  joined_at: string | null;
  /** Only for callers with members.manage or members.invite. */
  email?: string | null;
  phone?: string | null;
}

export type ChamberInvitationStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';

export interface ChamberInvitation {
  uuid: string;
  chamber: UserRef;
  /** Full for the chamber; masked in the invitee's own list. */
  contact: string;
  role: MembershipRole;
  status: ChamberInvitationStatus;
  message: string | null;
  invited_by: UserRef | null;
  expires_at: string | null;
  responded_at: string | null;
  created_at: string | null;
}

/**
 * GET /chamber-invitations (the invitee's inbox). `email_verification_needed`: the account has an
 * unverified email, so invitations sent to that email stay hidden until it is verified (Phase 09);
 * it never says whether such an invitation exists.
 */
export interface MyInvitationsData {
  items: ChamberInvitation[];
  email_verification_needed?: boolean;
}

export interface InvitationInput {
  contact: string;
  role: AssignableRole;
  message: string | null;
}

export interface RoleSetting {
  role: MembershipRole;
  permissions: string[];
  customized: boolean;
}

export interface RolesData {
  roles: RoleSetting[];
  /** Every permission key, in display order. */
  permissions: string[];
  assignable_roles: string[];
}

export interface Workload {
  user: UserRef;
  role: MembershipRole;
  active_cases: number;
  hearings_next_7_days: number;
  overdue_hearings: number;
  open_tasks: number;
  overdue_tasks: number;
  documents_30_days: number;
  last_activity_at: string | null;
}

export interface ChamberTotals {
  members: number;
  senior_advocates: number;
  advocates: number;
  junior_advocates: number;
  staff: number;
  pending_invitations: number;
  clients: number;
  cases: number;
  active_cases: number;
  hearings_this_week: number;
  overdue_hearings: number;
  open_tasks: number;
  overdue_tasks: number;
  documents: number;
}

export interface ChamberDashboard {
  totals: ChamberTotals;
  members: Workload[];
  generated_at: string;
}

export const CHAMBER_ACTIVITY_TYPES = [
  'chamber_created',
  'chamber_updated',
  'member_invited',
  'invitation_cancelled',
  'invitation_accepted',
  'invitation_rejected',
  'invitation_expired',
  'member_role_changed',
  'member_permissions_changed',
  'role_permissions_changed',
  'role_permissions_reset',
  'member_removed',
  'member_left',
  'case_assigned',
  'client_assigned',
  'hearing_assigned',
  'task_assigned',
] as const;
export type ChamberActivityType = (typeof CHAMBER_ACTIVITY_TYPES)[number];

export interface AuditEntry {
  uuid: string;
  type: ChamberActivityType;
  actor: UserRef | null;
  subject_user: UserRef | null;
  subject: { type: 'case' | 'client' | 'hearing' | 'task' | 'invitation' | 'chamber' | 'role'; uuid: string; label: string } | null;
  properties: Record<string, unknown>;
  created_at: string | null;
}

export interface AuditPage {
  items: AuditEntry[];
  pagination: Pagination;
}

export interface MemberActivity {
  source: 'chamber' | 'case' | 'document';
  /** A chamber activity type, a case activity type or a document activity type (per `source`). */
  type: string;
  case: { uuid: string; title: string } | null;
  document: { uuid: string; title: string } | null;
  subject_user: UserRef | null;
  properties: Record<string, unknown>;
  created_at: string | null;
}

export interface MemberActivityPage {
  items: MemberActivity[];
  next_before: string | null;
}

