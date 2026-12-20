import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

import type { Database } from '@/lib/database.types'
import { missingEnvVars } from '@/lib/env'

/** المسارات التي تتطلب تسجيل دخول */
export const PROTECTED_PATHS = ['/messages', '/notifications', '/bookmarks', '/settings']

/** المسارات التي لا تُعرض إلا للزائر */
export const GUEST_ONLY_PATHS = ['/login', '/register']

/**
 * تحديث الجلسة في كل طلب، مع حراسة المسارات الخاصة.
 * تُستدعى من src/middleware.ts.
 */
export async function updateSession(request: NextRequest, requestHeaders?: Headers) {
  const headers = requestHeaders ?? new Headers(request.headers)
  const nextOptions = { request: { headers } }

  // لا تُنشأ جلسة قبل ضبط متغيرات البيئة — تُعرض صفحة الإعداد بدل الانهيار الصامت
  if (missingEnvVars().length > 0) {
    return NextResponse.next(nextOptions)
  }

  let supabaseResponse = NextResponse.next(nextOptions)

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next(nextOptions)
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options)
          })
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl
  const isProtected = PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  const isGuestOnly = GUEST_ONLY_PATHS.includes(pathname)

  if (!user && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', `${pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(url)
  }

  if (user && isGuestOnly) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
