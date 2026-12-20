import type { NextRequest } from 'next/server'

import { updateSession } from '@/lib/supabase/middleware'
import { buildCsp } from '@/lib/security/csp'

export async function middleware(request: NextRequest) {
  // nonce عشوائية لكل طلب (UUID مشفّر Base64)
  const nonce = btoa(crypto.randomUUID())
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development')

  // نمرّر nonce و CSP في ترويسات الطلب حتى يضع Next.js الـ nonce على سكربتاته
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)

  const response = await updateSession(request, requestHeaders)
  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  matcher: [
    /*
     * كل المسارات ما عدا:
     * - ملفات الأصول الثابتة
     * - الصور
     * - ملفات الـ Metadata
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
}
