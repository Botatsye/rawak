import { NextResponse, type NextRequest } from 'next/server'

import { getSessionUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * مسار مختصر للملف الشخصي.
 * معالج مسار (لا صفحة) حتى يعود التحويل 307 حقيقياً في الترويسات.
 * الزائر يُحوَّل إلى تسجيل الدخول ثم يعود إلى هنا.
 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser()

  if (!user?.username) {
    return NextResponse.redirect(new URL('/login?next=/profile', request.url), 307)
  }

  return NextResponse.redirect(new URL(`/profile/${user.username}`, request.url), 307)
}
