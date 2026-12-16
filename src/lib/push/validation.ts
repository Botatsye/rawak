import type { PushPreferences } from '@/lib/push/types'

const EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  // Chrome Desktop يستخدم هذا المضيف لخدمة FCM
  'jmt17.google.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  'push.apple.com',
])

const HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
]

function isAllowedPushHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return EXACT_HOSTS.has(host) || HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
}

/** يتحقق من endpoint ويمنع SSRF والروابط غير الآمنة. */
export function validatePushEndpoint(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (raw.length < 20 || raw.length > 2048) return null

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }

  if (url.protocol !== 'https:') return null
  if (url.username || url.password || url.hash) return null
  if (url.port && url.port !== '443') return null
  if (!isAllowedPushHost(url.hostname)) return null

  return url.toString()
}

function isBase64Url(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(value)
}

function decodeKey(value: string): Buffer | null {
  try {
    return Buffer.from(value, 'base64url')
  } catch {
    return null
  }
}

export interface ValidatedSubscription {
  endpoint: string
  p256dh: string
  auth: string
  userAgent: string | null
}

export function validateSubscriptionPayload(value: unknown): ValidatedSubscription | null {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  const endpoint = validatePushEndpoint(body.endpoint)
  if (!endpoint) return null

  const keys = body.keys
  if (!keys || typeof keys !== 'object') return null
  const keyRecord = keys as Record<string, unknown>
  if (!isBase64Url(keyRecord.p256dh) || !isBase64Url(keyRecord.auth)) return null

  const p256dhBytes = decodeKey(keyRecord.p256dh)
  const authBytes = decodeKey(keyRecord.auth)
  if (!p256dhBytes || p256dhBytes.length !== 65 || p256dhBytes[0] !== 4) return null
  if (!authBytes || authBytes.length !== 16) return null

  const rawAgent = typeof body.userAgent === 'string' ? body.userAgent : ''
  const userAgent = rawAgent.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300) || null

  return {
    endpoint,
    p256dh: keyRecord.p256dh,
    auth: keyRecord.auth,
    userAgent,
  }
}

export function validatePreferencesPayload(value: unknown): Partial<PushPreferences> | null {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  const keys: (keyof PushPreferences)[] = [
    'enabled',
    'on_reply',
    'on_mention',
    'on_message',
    'on_like',
    'on_follow',
  ]

  const result: Partial<PushPreferences> = {}
  for (const key of keys) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') return null
      result[key] = body[key] as boolean
    }
  }

  return Object.keys(result).length > 0 ? result : null
}

export function isMissingPushSchema(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code ?? '') ||
    /push_subscriptions|push_preferences|read_at/i.test(error.message ?? '')
  )
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  )
}
