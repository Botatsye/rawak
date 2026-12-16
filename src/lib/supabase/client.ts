import { createBrowserClient } from '@supabase/ssr'

import type { Database } from '@/lib/database.types'
import { assertEnvReady } from '@/lib/env'

/**
 * عميل Supabase للمتصفح (Client Components).
 * الجلسات تُحفظ في ملفات تعريف الارتباط المشتركة مع الخادم.
 */
export function createClient() {
  assertEnvReady()

  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}

/**
 * عميل جاهز لقنوات Realtime: يمرّر رمز الجلسة قبل الاشتراك
 * حتى لا تُفتح القنوات بصلاحية زائر بعد إعادة تحميل الصفحة.
 */
export async function createRealtimeClient() {
  const supabase = createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (session?.access_token) {
    await supabase.realtime.setAuth(session.access_token)
  }
  return supabase
}
