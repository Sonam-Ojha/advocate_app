/**
 * Client fees, income and expenses (Phase 13). Contract: docs/NETWORK_AND_FINANCE.md.
 * Identical copy of the web file (frontend/src/features/finance/types.ts) — keep in sync.
 * Money is always an integer in minor units (paise); dates are `YYYY-MM-DD` practice dates.
 */

export type FeeType = 'fixed' | 'per_hearing' | 'hourly' | 'retainer' | 'custom';
export const FEE_TYPES: FeeType[] = ['fixed', 'per_hearing', 'hourly', 'retainer', 'custom'];

export type FeeStatus = 'draft' | 'issued' | 'cancelled';
export type FeePaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'overdue';
/** What the fee list can be filtered by. */
export type FeeFilter = FeeStatus | FeePaymentStatus | 'owing';
export const FEE_FILTERS: FeeFilter[] = ['owing', 'overdue', 'unpaid', 'partially_paid', 'paid', 'draft', 'cancelled'];

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'card' | 'other';
export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other'];

export type FinanceDirection = 'income' | 'expense';
export type FinanceCategory =
  | 'court_fees'
  | 'documentation'
  | 'travel'
  | 'clerk'
  | 'office'
  | 'other_expense'
  | 'consultation'
  | 'other_income'
  | 'custom';

interface NamedRef {
  uuid: string;
  name: string;
}
interface TitledRef {
  uuid: string;
  title: string;
}

export interface FeeItem {
  description: string;
  quantity: number;
  rate_minor: number;
  amount_minor: number;
}

export interface Fee {
  uuid: string;
  /** Null while the fee is a draft. */
  number: string | null;
  title: string;
  fee_type: FeeType;
  status: FeeStatus;
  /** Null unless the fee is issued. */
  payment_status: FeePaymentStatus | null;
  currency: string;
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  paid_minor: number;
  balance_minor: number;
  issue_date: string | null;
  due_date: string | null;
  client: NamedRef | null;
  case: TitledRef | null;
  last_reminded_at: string | null;
  created_at: string | null;
}

export interface FeePaymentLine {
  uuid: string;
  receipt_number: string;
  paid_on: string;
  method: PaymentMethod;
  amount_minor: number;
}

export interface FeeDetail extends Fee {
  tax_percent: number;
  notes: string | null;
  private_notes: string | null;
  cancel_reason: string | null;
  items: FeeItem[];
  payments: FeePaymentLine[];
  /** What this client has paid that no invoice has used yet. */
  client_advance_minor: number;
  /** The client has a portal account, so a reminder can reach them. */
  client_reachable: boolean;
  can: { edit: boolean; issue: boolean; delete: boolean; cancel: boolean; record_payment: boolean; apply_advance: boolean; remind: boolean };
}

export interface FeeItemInput {
  description: string;
  quantity?: number;
  rate_minor: number;
}

export interface FeeInput {
  client?: string;
  case?: string | null;
  title: string;
  fee_type: FeeType;
  items: FeeItemInput[];
  discount_minor?: number;
  tax_percent?: number;
  issue_date?: string | null;
  due_date?: string | null;
  notes?: string | null;
  private_notes?: string | null;
  /** Create only: save and issue in one step, optionally with the advocate's own invoice number. */
  issue?: boolean;
  number?: string | null;
}

export interface FeeListParams {
  q?: string;
  client?: string;
  case?: string;
  status?: FeeFilter | '';
  from?: string;
  to?: string;
  page?: number;
}

export interface ClientPayment {
  uuid: string;
  receipt_number: string;
  amount_minor: number;
  allocated_minor: number;
  /** The part no invoice has used: held as the client's advance. */
  unallocated_minor: number;
  currency: string;
  method: PaymentMethod;
  reference: string | null;
  paid_on: string;
  is_advance: boolean;
  notes: string | null;
  voided: { at: string; reason: string | null } | null;
  client: NamedRef | null;
  case: TitledRef | null;
  allocations: { fee: string | null; number: string | null; title: string | null; amount_minor: number }[];
  recorded_by: string | null;
  created_at: string | null;
}

export interface PaymentInput {
  /** A UUID made once per attempt: sending it again never records a second payment. */
  request_id: string;
  fee?: string | null;
  client?: string | null;
  case?: string | null;
  amount_minor: number;
  method: PaymentMethod;
  reference?: string | null;
  paid_on: string;
  notes?: string | null;
  confirm_duplicate?: boolean;
}

export interface PaymentListParams {
  client?: string;
  case?: string;
  method?: PaymentMethod | '';
  kind?: 'advance' | 'voided' | '';
  from?: string;
  to?: string;
  page?: number;
}

export interface CustomCategory {
  uuid: string;
  direction: FinanceDirection;
  name: string;
  is_active: boolean;
}

export interface FinanceCategories {
  built_in: Record<FinanceDirection, FinanceCategory[]>;
  custom: CustomCategory[];
  methods: PaymentMethod[];
  can_manage: boolean;
}

export interface EntryFile {
  uuid: string;
  name: string;
  extension: string;
  mime_type: string;
  size_bytes: number;
}

export interface FinanceEntry {
  uuid: string;
  direction: FinanceDirection;
  category: FinanceCategory;
  custom_category: CustomCategory | null;
  entry_date: string;
  amount_minor: number;
  currency: string;
  description: string;
  party: string | null;
  method: PaymentMethod | null;
  reference: string | null;
  case: TitledRef | null;
  client: NamedRef | null;
  files: EntryFile[];
  created_by: string | null;
  created_at: string | null;
}

export interface EntryInput {
  direction?: FinanceDirection;
  category?: FinanceCategory | null;
  custom_category?: string | null;
  entry_date: string;
  amount_minor: number;
  description: string;
  party?: string | null;
  method?: PaymentMethod | null;
  reference?: string | null;
  case?: string | null;
  client?: string | null;
}

export interface EntryListParams {
  direction?: FinanceDirection | '';
  category?: FinanceCategory | '';
  custom_category?: string;
  case?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
}

export type ReportPeriod = 'month' | 'quarter' | 'year' | 'last_12_months' | 'custom';
export const REPORT_PERIODS: ReportPeriod[] = ['month', 'quarter', 'year', 'last_12_months', 'custom'];

export interface PeriodParams {
  period: ReportPeriod;
  from?: string;
  to?: string;
}

export interface CategoryAmount {
  category: FinanceCategory;
  custom_category: string | null;
  amount_minor: number;
}

export interface FinanceSummary {
  from: string;
  to: string;
  currency: string;
  /** Payments received from clients in the period (advances included, voided excluded). */
  fee_income_minor: number;
  advance_received_minor: number;
  other_income_minor: number;
  income_minor: number;
  expense_minor: number;
  net_minor: number;
  payments_count: number;
  expense_by_category: CategoryAmount[];
  income_by_category: CategoryAmount[];
}

/** What clients owe today. */
export interface OutstandingTotals {
  outstanding_minor: number;
  unpaid_count: number;
  overdue_minor: number;
  overdue_count: number;
  advance_minor: number;
}

export interface MonthFigures {
  /** `YYYY-MM`. */
  month: string;
  income_minor: number;
  expense_minor: number;
  net_minor: number;
}

export interface CaseFigures {
  case: { uuid: string; title: string; case_number: string | null };
  billed_minor: number;
  received_minor: number;
  other_income_minor: number;
  expense_minor: number;
  net_minor: number;
  pending_minor: number;
}

export interface ClientOutstanding {
  client: NamedRef;
  billed_minor: number;
  paid_minor: number;
  balance_minor: number;
  overdue_minor: number;
  fees_count: number;
  oldest_due_date: string | null;
  received_minor: number;
  advance_minor: number;
}

export interface RecentTransaction {
  kind: 'payment' | 'entry';
  uuid: string;
  direction: FinanceDirection;
  date: string;
  amount_minor: number;
  /** Receipt number of a payment, description of an entry. */
  label: string;
  category: FinanceCategory | 'client_fee' | 'advance';
  custom_category: string | null;
  party: string | null;
  case: string | null;
}

export interface FinancePeriod {
  period: ReportPeriod;
  from: string;
  to: string;
}

export interface FinanceDashboard {
  period: FinancePeriod;
  summary: FinanceSummary;
  outstanding: OutstandingTotals;
  /** The last twelve months, oldest first. */
  monthly: MonthFigures[];
  cases: CaseFigures[];
  recent: RecentTransaction[];
  can_manage: boolean;
}

export interface FinanceReport {
  period: FinancePeriod;
  summary: FinanceSummary;
  outstanding: OutstandingTotals;
  monthly: MonthFigures[];
  cases: CaseFigures[];
}

export interface OutstandingReport {
  totals: OutstandingTotals;
  clients: ClientOutstanding[];
  today: string;
}

export interface FinanceSettings {
  invoice_prefix: string;
  invoice_next_number: number;
  receipt_prefix: string;
  receipt_next_number: number;
  number_padding: number;
  number_with_year: boolean;
  next_invoice_preview: string;
  next_receipt_preview: string;
  default_due_days: number;
  reminders_enabled: boolean;
  /** Days before the due date on which the client is reminded (0 = on the day). */
  reminder_days: number[];
  /** Days between reminders once overdue (0 = never). */
  overdue_reminder_every: number;
  business_name: string | null;
  business_name_default: string;
  business_address: string | null;
  tax_id: string | null;
  tax_label: string | null;
  invoice_terms: string | null;
  currency: string;
  can_manage: boolean;
}

export type FinanceSettingsInput = Partial<
  Omit<FinanceSettings, 'next_invoice_preview' | 'next_receipt_preview' | 'business_name_default' | 'currency' | 'can_manage'>
>;

export type FinanceAuditType =
  | 'fee_created'
  | 'fee_updated'
  | 'fee_issued'
  | 'fee_cancelled'
  | 'fee_deleted'
  | 'payment_recorded'
  | 'payment_voided'
  | 'advance_applied'
  | 'entry_created'
  | 'entry_updated'
  | 'entry_deleted'
  | 'file_added'
  | 'file_removed'
  | 'settings_updated'
  | 'report_exported'
  | 'reminder_sent';

export interface FinanceAuditEntry {
  uuid: string;
  type: FinanceAuditType;
  subject_type: string | null;
  subject_uuid: string | null;
  properties: Record<string, unknown>;
  actor: string | null;
  at: string | null;
}

/** Dashboard widget (advocate): `can_view: false` and nothing else for a member without the permission. */
export interface FeesWidgetData extends Partial<OutstandingTotals> {
  can_view: boolean;
  currency?: string;
  received_this_month_minor?: number;
  expense_this_month_minor?: number;
}

// ── Client portal (read-only) ───────────────────────────────────────────

export interface MyFeeSummary {
  currency: string;
  billed_minor: number;
  paid_minor: number;
  balance_minor: number;
  overdue_minor: number;
  owing_count: number;
  next_due_date: string | null;
}

export interface MyFee {
  uuid: string;
  number: string;
  title: string;
  fee_type: FeeType;
  payment_status: FeePaymentStatus | null;
  currency: string;
  total_minor: number;
  paid_minor: number;
  balance_minor: number;
  issue_date: string | null;
  due_date: string | null;
  case: TitledRef | null;
  practice: string | null;
  advocate: string | null;
}

export interface MyFeeDetail extends MyFee {
  notes: string | null;
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  tax_percent: number;
  items: FeeItem[];
  payments: FeePaymentLine[];
}

export interface MyPayment {
  uuid: string;
  receipt_number: string;
  amount_minor: number;
  advance_minor: number;
  currency: string;
  method: PaymentMethod;
  paid_on: string;
  case: TitledRef | null;
  invoices: string[];
}
