import { createClient as createAdminClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/database.types'

/**
 * عميل service_role للخادم فقط.
 * لا تستورده من أي مكوّن يحمل 'use client'؛ المفتاح غير NEXT_PUBLIC
 * فلا يُضمَّن في حزمة المتصفّح.
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY
  if (!url || !key) return null

  return createAdminClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
