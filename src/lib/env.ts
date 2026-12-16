/**
 * التحقق من متغيرات البيئة.
 * يعيد رسالة عربية واضحة بدل انهيار صامت عند غياب الإعداد.
 */
const REQUIRED_PUBLIC = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'] as const

export const SUPABASE_NOT_CONFIGURED = 'SUPABASE_NOT_CONFIGURED'

export class SupabaseNotConfiguredError extends Error {
  readonly missing: string[]

  constructor(missing: string[]) {
    super(`${SUPABASE_NOT_CONFIGURED}: ${missing.join('، ')}`)
    this.name = 'SupabaseNotConfiguredError'
    this.missing = missing
  }
}

export function missingEnvVars(): string[] {
  const missing: string[] = []

  // مهمّ: يجب أن يكون الوصول حرفيّاً (process.env.NEXT_PUBLIC_...) لا ديناميكياً
  // (process.env[key]) — فNext.js يُضمِّن قيم NEXT_PUBLIC_* في حزمة المتصفّح عند
  // القراءة الحرفية فقط؛ أمّا القراءة الديناميكية فتُنتج undefined في المتصفّح
  // فيُظنّ أنّ الإعدادات ناقصة على كل صفحة تعمل في المتصفّح.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || url.trim() === '' || url.includes('YOUR_')) {
    missing.push(REQUIRED_PUBLIC[0])
  }
  if (!anonKey || anonKey.trim() === '' || anonKey.includes('YOUR_')) {
    missing.push(REQUIRED_PUBLIC[1])
  }

  return missing
}

export function assertEnvReady(): void {
  const missing = missingEnvVars()
  if (missing.length > 0) {
    throw new SupabaseNotConfiguredError(missing)
  }
}

/** عنوان المشروع العام في بيانات Supabase */
export function supabaseProjectRef(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) return null
  const match = url.match(/https:\/\/([a-z0-9-]+)\.supabase\./i)
  return match ? match[1] : null
}
