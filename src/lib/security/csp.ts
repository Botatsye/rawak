/**
 * بناء ترويسة Content-Security-Policy ديناميكياً لكل طلب.
 * تُستخدم في src/middleware.ts: تُولَّد nonce عشوائية لكل طلب،
 * ويُمرَّر CSP في ترويسة الطلب حتى يلتقطها Next.js ويضعها على سكربتاته المضمّنة.
 */
export function buildCsp(nonce: string, isDev = false): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  let supabaseHost = ''
  try {
    supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : ''
  } catch {
    supabaseHost = ''
  }

  // نطاقات Supabase الفعلية إن عُرفت، وإلا النطاقات العامة
  const connectSrc = supabaseHost
    ? `https://${supabaseHost} wss://${supabaseHost}`
    : 'https://*.supabase.co wss://*.supabase.co'

  const imgSrc = supabaseHost
    ? `https://${supabaseHost} data: blob:`
    : 'https://*.supabase.co data: blob:'

  // nonce + strict-dynamic بدل unsafe-inline في الإنتاج؛ unsafe-eval للتطوير فقط
  const scriptSrc = [
    "script-src 'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    isDev ? "'unsafe-eval'" : '',
  ]
    .filter(Boolean)
    .join(' ')

  return [
    "default-src 'self'",
    `img-src 'self' ${imgSrc}`,
    `connect-src 'self' ${connectSrc}`,
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    scriptSrc,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}
