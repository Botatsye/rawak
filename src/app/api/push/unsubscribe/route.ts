import { createClient } from '@/lib/supabase/server'
import { isSameOrigin, jsonResponse, readJsonBody } from '@/lib/push/http'
import { validatePushEndpoint } from '@/lib/push/validation'

export const dynamic = 'force-dynamic'

/** حذف اشتراك إشعارات الدفع للجهاز الحالي. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonResponse({ ok: false, error: 'طلب غير مسموح.' }, 403)
  }

  const body = await readJsonBody(request)
  const endpoint =
    body && typeof body === 'object'
      ? validatePushEndpoint((body as Record<string, unknown>).endpoint)
      : null
  if (!endpoint) {
    return jsonResponse({ ok: false, error: 'عنوان الاشتراك غير صالح.' }, 400)
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return jsonResponse({ ok: false, error: 'يلزم تسجيل الدخول.' }, 401)
  }

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint)
    .eq('user_id', user.id)

  if (error && !/42P01|PGRST204|PGRST205/.test(error.code ?? '')) {
    return jsonResponse({ ok: false, error: 'تعذّر إلغاء الاشتراك.' }, 500)
  }

  return jsonResponse({ ok: true })
}
