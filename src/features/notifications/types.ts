/**
 * Notification preferences, delivery history and push tokens (Phase 07).
 * Keep in sync with backend App\Services\Notifications\NotificationPreferences,
 * App\Http\Resources\DeliveryResource and docs/HEARINGS_AND_REMINDERS.md.
 */
export const NOTIFICATION_CHANNELS = ['in_app', 'push', 'email', 'sms', 'whatsapp'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];
/** `chamber_updates` (Phase 08): chamber invitations, role changes, removal and assignments. */
/** `subscription` (Phase 11): expiry reminders, payments and access changes. */
/** `account_updates` (Phase 16): messages from the platform team (announcements, support, verification, deletion, appeals). */
/** `network_updates` (Phase 13): connection requests and case referrals. `fee_updates`: invoices, payments and fee reminders. */
export type NotificationCategory =
  | 'hearing_reminders'
  | 'hearing_updates'
  | 'chamber_updates'
  | 'subscription'
  | 'court_updates'
  | 'network_updates'
  | 'fee_updates'
  | 'account_updates';
export type DeliveryStatus = 'pending' | 'sent' | 'logged' | 'delivered' | 'failed' | 'skipped';

export interface ChannelPreference {
  channel: NotificationChannel;
  enabled: boolean;
  /** The deployment has this channel switched on. */
  available: boolean;
  /** In-app notifications are always on. */
  locked: boolean;
}

export interface NotificationPreferences {
  categories: { key: NotificationCategory; channels: ChannelPreference[] }[];
}

export interface NotificationDelivery {
  uuid: string;
  category: NotificationCategory;
  kind: string;
  /** Already translated by the API. */
  title: string;
  channel: NotificationChannel;
  provider: string | null;
  status: DeliveryStatus;
  error_code: string | null;
  created_at: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  failed_at: string | null;
}
