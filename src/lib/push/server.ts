import { after } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { sendNotification, setVapidDetails } from 'web-push'

import type { Database } from '@/lib/database.types'
import {
  PUSH_EVENT_PREFERENCE,
  type PushEvent,
  type PushPreferenceKey,
  type PushPreferencesRow,
} from '@/lib/push/types'

type PushSubscriptionSecretRow = Pick<
  Database['public']['Tables']['push_subscriptions']['Row'],
  'id' | 'endpoint' | 'p256dh' | 'auth'
>

let configured: boolean | null = null

/** يتحقق من مفاتيح VAPID مرة واحدة، ويعود بهدوء عند غيابها. */
export function isPushConfigured(): boolean {
  if (configured !== null) return configured

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const rawSubject = process.env.VAPID_SUBJECT?.trim()

  if (!publicKey || !privateKey || !rawSubject) {
    configured = false
    return false
  }

  // web-push يشترط mailto: أو https: في subject؛ نضيف mailto: تلقائياً للبريد المجرد.
  const subject = /^(mailto:|https?:\/\/)/i.test(rawSubject) ? rawSubject : `mailto:${rawSubject}`

  try {
    setVapidDetails(subject, publicKey, privateKey)
    configured = true
  } catch {
    configured = false
  }

  return configured
}

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY
  if (!url || !key) return null

  return createAdminClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export interface PushMessage {
  userId: string
  actorId: string
  event: PushEvent
  title: string
  body: string
  url: string
  tag?: string
}

export interface PushResult {
  skipped: boolean
  sent?: number
  removed?: number
  failed?: number
}

/** يرسل إشعاراً لكل اشتراكات المستخدم، ويحذف الاشتراكات المنتهية. */
export async function sendPushToUser(message: PushMessage): Promise<PushResult> {
  if (!message.userId || message.userId === message.actorId) return { skipped: true }
  if (!isPushConfigured()) return { skipped: true }

  const admin = adminClient()
  if (!admin) return { skipped: true }

  const preferenceKey: PushPreferenceKey = PUSH_EVENT_PREFERENCE[message.event]

  const { data: preferencesData, error: preferencesError } = await admin
    .from('push_preferences')
    .select('*')
    .eq('user_id', message.userId)
    .returns<PushPreferencesRow[]>()
    .maybeSingle()

  const preferences = (preferencesData ?? null) as PushPreferencesRow | null
  if (preferencesError) return { skipped: true }
  if (preferences && (!preferences.enabled || !preferences[preferenceKey])) {
    return { skipped: true }
  }

  const { data: subscriptionsData, error: subscriptionsError } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', message.userId)
    .returns<PushSubscriptionSecretRow[]>()

  const subscriptions = (subscriptionsData ?? []) as PushSubscriptionSecretRow[]
  if (subscriptionsError || subscriptions.length === 0) {
    return { skipped: true }
  }

  const url =
    message.url.startsWith('/') && !message.url.startsWith('//') ? message.url : '/'
  const payload = JSON.stringify({
    title: message.title.slice(0, 120),
    body: message.body.slice(0, 160),
    url,
    tag: message.tag,
  })

  const results = await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { timeout: 4000, TTL: 3600 },
        )
        return 'sent' as const
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode
        if (statusCode === 404 || statusCode === 410) {
          await admin.from('push_subscriptions').delete().eq('id', subscription.id)
          return 'removed' as const
        }
        throw error
      }
    }),
  )

  let sent = 0
  let removed = 0
  let failed = 0
  for (const result of results) {
    if (result.status === 'fulfilled') {
      if (result.value === 'sent') sent += 1
      else removed += 1
    } else {
      failed += 1
    }
  }

  return { skipped: false, sent, removed, failed }
}

/** يرسل بعد إتمام الرد حتى لا يتأخر المستخدم. */
export function queuePushToUser(message: PushMessage): void {
  try {
    after(() => sendPushToUser(message))
  } catch {
    void sendPushToUser(message)
  }
}
