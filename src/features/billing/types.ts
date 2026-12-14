/**
 * Subscription and billing contracts (Phase 11, docs/SUBSCRIPTIONS.md; Phase 17, docs/SUBSCRIPTION_MANAGEMENT.md,
 * docs/BILLING_AND_INVOICES.md). Field names are the API's; the website keeps its own copy
 * (`frontend/src/features/billing/types.ts`) — keep the shared parts in sync.
 * Money is always in minor units (paise); dates are ISO 8601 strings.
 *
 * Mobile store billing (D9, docs/PAYMENT_ARCHITECTURE.md): the app shows status, plans, usage, history and invoices only.
 * Intentionally left out of this copy (there is no purchase in the app): CheckoutResponse, CheckoutInput, SimulateResponse,
 * PriceQuote, PlanChangeKind, PlanChangePreview and QuoteResponse. Everything else has the website's names and shapes.
 */
export type BillingCycle = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom';

/** `PlanFeature` on the server, in the order the screens list them. */
export const PLAN_FEATURES = [
  'ai_assistant',
  'legal_ai',
  'chambers',
  'networking',
  'finance',
  'community',
  'court_tracker',
  'groups',
  'case_referrals',
  'finance_reports',
  'advanced_analytics',
  'legal_knowledge',
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

/** `PlanLimit` on the server, in the order the screens list them. null = unlimited. */
export const PLAN_LIMITS = [
  'ai_daily_requests',
  'ai_monthly_requests',
  'ai_monthly_tokens',
  'active_cases',
  'clients',
  'storage_mb',
  'upload_mb',
  'chamber_members',
  'junior_advocates',
  'groups',
  'case_referrals_monthly',
] as const;
export type PlanLimit = (typeof PLAN_LIMITS)[number];

/** Where an advocate stands right now (computed by the server on every request; `AccessStatus`). */
export type AccessStatus =
  | 'complimentary'
  | 'free_launch'
  | 'trial'
  | 'active'
  | 'grace'
  | 'expired'
  | 'cancelled'
  | 'suspended'
  | 'refunded'
  | 'pending_payment'
  | 'none';

export interface PlanSummary {
  uuid: string;
  code: string;
  name: string;
  billing_cycle: BillingCycle;
}

/** `auth/me` → `subscription` and `billing/subscription` → `access` (`AccessState::toArray()`). */
export interface SubscriptionAccess {
  /** False while the Super Admin has not switched enforcement on: nobody is restricted. */
  enforced: boolean;
  mode: 'full' | 'read_only';
  status: AccessStatus;
  plan: PlanSummary | null;
  features: PlanFeature[];
  /** null = no limit. */
  limits: Partial<Record<PlanLimit, number | null>>;
  ends_at: string | null;
  grace_ends_at: string | null;
  days_left: number | null;
  renewal_due: boolean;
  complimentary: {
    type: 'lifetime' | 'temporary';
    expires_at: string | null;
    /** Phase 17 (D5): the plan whose entitlements apply; null = every feature, no limits. */
    plan?: { uuid: string; code: string; name: string } | null;
  } | null;
  // Phase 17 (sent by Phase 17 servers; optional so an older session copy still reads).
  plan_version?: { uuid: string; version: number } | null;
  /** The stored row's status (`SubscriptionStatus` on the server). */
  subscription_status?: string | null;
  /** Renewal stopped by the advocate: access continues until `ends_at`. */
  cancel_at_period_end?: boolean;
  scheduled_change?: { plan: { uuid: string; code: string; name: string } | null; at: string | null } | null;
  /** While free launch applies to this advocate; `paid_mode_starts_at` once the Super Admin has scheduled its end. */
  free_launch?: { paid_mode_starts_at: string | null } | null;
}

export interface BillingPlan {
  uuid: string;
  code: string;
  name: string;
  description: string | null;
  billing_cycle: BillingCycle;
  duration_months: number;
  price_minor: number;
  discount_percent: number;
  discount_minor: number;
  tax_minor: number;
  payable_minor: number;
  currency: string;
  features: PlanFeature[];
  limits: Partial<Record<PlanLimit, number | null>>;
  is_active: boolean;
  sort_order: number;
  // Phase 17 (D2).
  status?: string | null;
  visibility?: 'public' | 'invitation' | 'hidden' | string | null;
  is_recommended?: boolean;
  is_free?: boolean;
  duration_unit?: 'months' | 'days';
  duration_days?: number | null;
  fixed_discount_minor?: number;
  promo_label?: string | null;
  available_from?: string | null;
  available_until?: string | null;
  trial_eligible?: boolean;
  trial_days?: number | null;
  grace_days?: number | null;
  renewal_mode?: string;
}

/** `sandbox` = the development gateway: payments are simulated, no money moves. */
export interface PaymentsInfo {
  gateway: string;
  available: boolean;
  sandbox: boolean;
}

export interface PlansResponse {
  plans: BillingPlan[];
  payments: PaymentsInfo;
  trial_days: number;
  grace_days: number;
  // Phase 17 (D4).
  plans_visible?: boolean;
  purchases_enabled?: boolean;
  free_launch?: boolean;
}

export interface SubscriptionRecord {
  uuid: string;
  status: string;
  source: 'trial' | 'payment' | 'manual' | string;
  plan: PlanSummary | null;
  started_at: string | null;
  current_period_start: string | null;
  ends_at: string | null;
  trial_started_at: string | null;
  // Phase 17 (D1, D7).
  plan_version?: { uuid: string; version: number } | null;
  cancel_at_period_end?: boolean;
  cancel_requested_at?: string | null;
  cancelled_at?: string | null;
  scheduled_change_at?: string | null;
  suspended_at?: string | null;
  status_changed_at?: string | null;
}

export interface SubscriptionResponse {
  access: SubscriptionAccess | null;
  subscription: SubscriptionRecord | null;
  payments: PaymentsInfo;
  grace_days: number;
  reminder_days: number[];
}

/** Answer of the plan-change, cancel, trial and free-plan writes (the app uses only the free ones). */
export interface SubscriptionStateResponse {
  access: SubscriptionAccess | null;
  subscription: SubscriptionRecord | null;
}

export interface PlanInvitation {
  uuid: string;
  expires_at: string | null;
  plan: BillingPlan;
}

/** `GET /billing/usage` — counts only. `used` is null where nothing is counted (upload size). */
export interface UsageEntry {
  used: number | null;
  limit: number | null;
  remaining: number | null;
}

export interface UsageResponse {
  usage: Partial<Record<PlanLimit, UsageEntry>> & Record<string, UsageEntry>;
  features: string[];
  status: AccessStatus;
  enforced: boolean;
}

export type PaymentStatus = 'created' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded' | 'partially_refunded';

export interface BillingPayment {
  uuid: string;
  status: PaymentStatus;
  purpose: 'new' | 'renewal' | string;
  gateway: string;
  plan: { code: string | null; name: string | null; billing_cycle: BillingCycle | null };
  base_minor: number;
  discount_minor: number;
  tax_minor: number;
  amount_minor: number;
  currency: string;
  failure_code: string | null;
  paid_at: string | null;
  failed_at: string | null;
  created_at: string | null;
  invoice: { uuid: string; number: string } | null;
  // Phase 17 group B.
  coupon?: { code: string; discount_minor: number } | null;
  credit_minor?: number;
  refunded_minor?: number;
  refund_status?: 'none' | 'partial' | 'full';
  cancelled_at?: string | null;
  can_cancel?: boolean;
}

export interface PaymentResponse {
  payment: BillingPayment;
  access: SubscriptionAccess | null;
}

export interface CreditNote {
  uuid: string;
  number: string | null;
  type: string;
  amount_minor: number;
  currency: string;
  status: string;
  succeeded_at: string | null;
}

export interface BillingInvoice {
  uuid: string;
  number: string;
  billed_name: string;
  plan_name: string;
  billing_cycle: BillingCycle | null;
  base_minor: number;
  discount_minor: number;
  tax_minor: number;
  amount_minor: number;
  currency: string;
  period_start: string;
  period_end: string;
  issued_at: string;
  seller: { name: string; address: string | null; state?: string | null; gstin?: string | null; tax_id: string | null };
  // Phase 17 group B (D12): until tax invoices are switched on, an invoice is a payment receipt, not a GST tax invoice.
  title?: 'tax_invoice' | 'invoice_receipt';
  is_tax_invoice?: boolean;
  coupon_code?: string | null;
  tax_label?: string | null;
  tax_percent?: number | null;
  payment_status?: PaymentStatus | null;
  transaction_reference?: string | null;
  credit_notes?: CreditNote[];
}

export type RefundStatus = 'pending' | 'succeeded' | 'failed' | string;

/** `GET /billing/refunds` — the advocate's refunds; a succeeded one has a credit note. */
export interface BillingRefund {
  uuid: string;
  type: 'full' | 'partial' | string;
  status: RefundStatus;
  amount_minor: number;
  currency: string;
  credit_note_number: string | null;
  requested_at: string | null;
  succeeded_at: string | null;
  payment: { uuid: string; invoice: string | null };
}
