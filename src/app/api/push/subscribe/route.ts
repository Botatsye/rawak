import { createClient } from '@/lib/supabase/server'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'
import { isSameOrigin, jsonResponse, readJsonBody } from '@/lib/push/http'
import type { PushSubscriptionRow } from '@/lib/push/types'
import { isMissingPushSchema, validateSubscriptionPayload } from '@/lib/push/validation'

type SubscriptionOwnerRow = Pick<PushSubscriptionRow, 'id' | 'user_id'>

export const dynamic = 'force-dynamic'

/** حفظ اشتراك إشعارات الدفع للجهاز الحالي. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false, error: 'طلب غير مسموح.' }, 403)
  }

  const body = await readJsonBody(request)
  const subscription = validateSubscriptionPayload(body)
  if (!subscription) {
    return jsonResponse({ ok: false, error: 'بيانات الاشتراك غير صالحة.' }, 400)
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return jsonResponse({ ok: false, error: 'يلزم تسجيل الدخول.' }, 401)
  }

  if (!(await consumeRateLimit(supabase, `push-subscribe:${user.id}`, 3600, 30))) {
    return jsonResponse({ ok: false, error: RATE_LIMIT_MESSAGE }, 429)
  }

  const { data: existingData, error: existingError } = await supabase
    .from('push_subscriptions')
    .select('id, user_id')
    .eq('endpoint', subscription.endpoint)
    .returns<SubscriptionOwnerRow[]>()
    .maybeSingle()

  const existing = (existingData ?? null) as SubscriptionOwnerRow | null
  if (existingError) {
    if (isMissingPushSchema(existingError)) {
      return jsonResponse(
        { ok: false, error: 'إشعارات الدفع تحتاج تطبيق sql/012_realtime_and_push.sql على القاعدة.' },
        503,
      )
    }
    return jsonResponse({ ok: false, error: 'تعذّر حفظ الاشتراك.' }, 500)
  }

  if (existing && existing.user_id !== user.id) {
    return jsonResponse({ ok: false, error: 'هذا الجهاز مشترك بحساب آخر.' }, 409)
  }

  const record = {
    endpoint: subscription.endpoint,
    p256dh: subscription.p256dh,
    auth: subscription.auth,
    user_agent: subscription.userAgent,
    updated_at: new Date().toISOString(),
  }

  const { error } = existing
    ? await supabase.from('push_subscriptions').update(record).eq('id', existing.id).eq('user_id', user.id)
    : await supabase.from('push_subscriptions').insert({ ...record, user_id: user.id })

  if (error) {
    if (isMissingPushSchema(error)) {
      return jsonResponse(
        { ok: false, error: 'إشعارات الدفع تحتاج تطبيق sql/012_realtime_and_push.sql على القاعدة.' },
        503,
      )
    }
    return jsonResponse({ ok: false, error: 'تعذّر حفظ الاشتراك.' }, 500)
  }

  return jsonResponse({ ok: true })
}
