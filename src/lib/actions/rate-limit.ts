import { headers } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/database.types'

/**
 * حدّ معدّل مركزي في قاعدة البيانات (جدول rate_limits).
 * عند تعذّر الاستدعاء نسمح بالطلب حتى لا يتعطّل الموقع إن لم يُطبَّق سكربت
 * SQL بعد، مع تسجيل الخطأ في الخادم.
 */

/** يسجّل محاولة ويعيد true إن بقيت ضمن الحدّ */
export async function consumeRateLimit(
  supabase: SupabaseClient<Database>,
  bucket: string,
  windowSeconds: number,
  maxHits: number,
): Promise<boolean> {
  return callRateLimit('consume_rate_limit', supabase, bucket, windowSeconds, maxHits)
}

/** يفحص بلا تسجيل محاولة: true إن كان مسموحاً بالمحاولة الآن */
export async function checkRateLimit(
  supabase: SupabaseClient<Database>,
  bucket: string,
  windowSeconds: number,
  maxHits: number,
): Promise<boolean> {
  return callRateLimit('check_rate_limit', supabase, bucket, windowSeconds, maxHits)
}

async function callRateLimit(
  fn: 'consume_rate_limit' | 'check_rate_limit',
  supabase: SupabaseClient<Database>,
  bucket: string,
  windowSeconds: number,
  maxHits: number,
): Promise<boolean> {
  const { data, error } = await supabase.rpc(fn, {
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
    p_max_hits: maxHits,
  })

  if (error) {
    console.error('تعذّر فحص حدّ المعدّل:', error.message)
    return true
  }

  return data === true
}

/**
 * عنوان الطالب كما يراه الخادم.
 * نفضّل x-real-ip ثم آخر عنوان في x-forwarded-for، لأن أول القائمة قد يكتبه
 * العميل نفسه. عند غياب العنوان نرجع 'unknown' (حدّ أوسع لكل اسم).
 */
export async function clientIp(): Promise<string> {
  const store = await headers()
  const realIp = store.get('x-real-ip')?.trim()
  const forwarded = store.get('x-forwarded-for')?.split(',').pop()?.trim()
  const ip = realIp || forwarded || ''
  return ip.length > 0 && ip.length <= 45 ? ip : 'unknown'
}

export const RATE_LIMIT_MESSAGE = 'تجاوزت الحدّ المسموح من المحاولات؛ يُرجى الانتظار قليلاً ثم إعادة المحاولة.'
