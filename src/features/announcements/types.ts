/**
 * Announcements from the platform team (Phase 16). Mirrors backend App\Services\Announcements\AnnouncementPayloads::forUser.
 * Title and body are plain text in the reader's language: Hindi when the reader's language is Hindi and a Hindi text exists,
 * otherwise English (`content_locale` says which).
 */
export type AnnouncementType = 'general' | 'feature' | 'maintenance' | 'policy' | 'security' | 'event' | 'promotion';
/** Phase 18: where it is shown (the app shows banners first, then cards; a popup opens once). */
export type AnnouncementPlacement = 'card' | 'banner' | 'popup';
export type AnnouncementPriority = 'low' | 'normal' | 'high' | 'critical';

export interface Announcement {
  uuid: string;
  type: AnnouncementType;
  /** Already translated by the API. */
  type_label: string;
  priority: AnnouncementPriority;
  title: string;
  body: string;
  content_locale: 'en' | 'hi';
  starts_at: string | null;
  ends_at: string | null;
  published_at: string | null;
  requires_acknowledgement: boolean;
  dismissible: boolean;
  seen_at: string | null;
  acknowledged_at: string | null;
  /** Phase 18 (missing from older servers = card). */
  placement?: AnnouncementPlacement;
  /** Phase 18: an optional https link with its label in the reader's language. */
  link?: { url: string; label: string } | null;
}

/** Error codes of the announcement actions (translated as `announcements.errors.<code>`). */
export const ANNOUNCEMENT_ERRORS = ['announcement_acknowledge_first', 'announcement_not_dismissible', 'announcement_no_acknowledgement'] as const;
