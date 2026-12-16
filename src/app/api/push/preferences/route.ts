import { createClient } from '@/lib/supabase/server'
import { fetchPushPreferences } from '@/lib/push/preferences'
import { isSameOrigin, jsonResponse, readJsonBody } from '@/lib/push/http'
import { DEFAULT_PUSH_PREFERENCES, type PushPreferencesRow } from '@/lib/push/types'
import { isMissingPushSchema, validatePreferencesPayload } from '@/lib/push/validation'

export const dynamic = 'force-dynamic'

/** قراءة تفضيلات إشعارات الدفع للمستخدم الحالي. */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return jsonResponse({ ok: false, error: 'يلزم تسجيل الدخول.' }, 401)
  }

  const result = await fetchPushPreferences(user.id)
  return jsonResponse({ ok: true, ...result })
}

/** تحديث تفضيلات إشعارات الدفع. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false, error: 'طلب غير مسموح.' }, 403)
  }

  const body = await readJsonBody(request)
  const preferences = validatePreferencesPayload(body)
  if (!preferences) {
    return jsonResponse({ ok: false, error: 'بيانات التفضيلات غير صالحة.' }, 400)
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return jsonResponse({ ok: false, error: 'يلزم تسجيل الدخول.' }, 401)
  }

  const row: PushPreferencesRow = {
    user_id: user.id,
    ...DEFAULT_PUSH_PREFERENCES,
    ...preferences,
    updated_at: new Date().toISOString(),
  }
  const { error } = await supabase
    .from('push_preferences')
    .upsert(row, { onConflict: 'user_id' })

  if (error) {
    if (isMissingPushSchema(error)) {
      return jsonResponse(
        { ok: false, error: 'إشعارات الدفع تحتاج تطبيق sql/012_realtime_and_push.sql على القاعدة.' },
        503,
      )
    }
    return jsonResponse({ ok: false, error: 'تعذّر حفظ التفضيلات.' }, 500)
  }

  return jsonResponse({ ok: true })
}
