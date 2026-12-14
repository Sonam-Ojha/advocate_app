/**
 * Response envelope shared by every LegalWorkspace API endpoint.
 * Keep in sync with backend `App\Support\Api\ApiResponse`.
 */
export interface ApiSuccess<T> {
  success: true
  data: T
  message?: string | null
  meta?: Record<string, unknown>
}

export interface ApiFailure {
  success: false
  message: string
  code: string
  errors?: Record<string, string[]>
  /** e.g. `{ permission }` for 403 `permission_denied` (Phase 08). */
  meta?: Record<string, unknown>
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure

export type HealthStatus = 'ok' | 'error' | 'not_configured'

export interface HealthReport {
  status: 'ok' | 'degraded'
  version: string
  checks: Record<string, { status: HealthStatus; message?: string | null }>
  timestamp: string
}

/** Upload kinds of `config.app.uploads` (Phase 19, D6). */
export type UploadKind = 'documents' | 'chat' | 'photo' | 'verification' | 'support'

export interface PublicConfig {
  branding: {
    app_name: string
    company_name: string
    support_email: string | null
    website_url: string | null
    logo_url: string | null
  }
  localization: {
    default_locale: string
    fallback_locale: string
    supported_locales: { code: string; native_name: string; english_name: string; dir: 'ltr' | 'rtl' }[]
  }
  auth: {
    email_password_enabled: boolean
    mobile_otp_enabled: boolean
    advocate_self_registration: boolean
    advocate_verification_required: boolean
    otp_length: number
    otp_resend_seconds: number
    /** True while codes go to the development test adapter instead of SMS. */
    otp_test_mode: boolean
    password_min_length: number
  }
  features: Record<string, boolean>
  /** Document upload limits and OCR (Phase 06). */
  documents: {
    max_upload_mb: number
    max_files_per_upload: number
    scan_max_pages: number
    scan_max_page_mb: number
    allowed_extensions: string[]
    ocr_enabled: boolean
    ocr_languages: string[]
  }
  api: { version: string; supported_versions: string[] }
  /** Phase 18: maintenance, app versions, registration switches and support contacts. */
  app?: {
    maintenance: { enabled: boolean; message: { en: string | null; hi: string | null }; ends_at: string | null }
    versions: Partial<Record<'android' | 'ios', { minimum: string | null; latest: string | null; store_url: string | null }>> & {
      message?: { en: string | null; hi: string | null }
    }
    registration: { advocates: boolean; clients: boolean }
    support: { email: string | null; phone: string | null; whatsapp: string | null; hours: { en: string | null; hi: string | null } }
    /** Phase 19 (D6): the largest single upload per kind, in MB (console setting; the server still decides). */
    uploads?: Partial<Record<UploadKind, number>>
  }
  /** Phase 18: "coming soon" labels of switched-off features, per language. */
  feature_labels?: Record<string, Record<string, string>>
}
