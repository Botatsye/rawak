import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

import type { Database, Gender, UserRole } from '@/lib/database.types'
import { assertEnvReady, missingEnvVars } from '@/lib/env'

/**
 * عميل Supabase للخادم (Server Components + Server Actions).
 * يقرأ الجلسة من ملفات تعريف الارتباط ويحدّثها عند الحاجة.
 */
export async function createClient() {
  assertEnvReady()

  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options)
            })
          } catch {
            // استدعاءات Server Actions داخل try/catch تُبطل إمكانية التعديل — نتجاهلها بأمان
          }
        },
      },
    },
  )
}

/** المستخدم الحالي أو null */
export async function getCurrentUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
}

export interface SessionHeaderData {
  user: {
    id: string
    username: string
    fullName: string
    avatarPath: string | null
    role: UserRole
    gender: Gender | null
    usernameChangedAt: string | null
    seenHints: string[]
    isSuspended: boolean
    suspendedUntil: string | null
    suspendReason: string | null
  } | null
  notifications: number
  messages: number
}

/**
 * بيانات الترويسة في طلب واحد: عميل واحد، تحقّق واحد من الجلسة،
 * ثم حساب المستخدم والعدّادات بالتوازي. الزائر بلا جلسة يعود فوراً.
 */
export async function getSessionHeaderData(): Promise<SessionHeaderData> {
  if (missingEnvVars().length > 0) {
    return { user: null, notifications: 0, messages: 0 }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { user: null, notifications: 0, messages: 0 }

  const [accountResult, notificationsResult, messagesResult] = await Promise.all([
    supabase.rpc('get_my_account_state'),
    supabase.rpc('get_unread_notification_count'),
    supabase.rpc('get_unread_dm_count'),
  ])

  const profile = accountResult.data?.[0] ?? null
  const until = profile?.suspended_until ?? null
  const active = Boolean(profile?.is_suspended) && (!until || new Date(until).getTime() > Date.now())

  return {
    user: {
      id: user.id,
      username: profile?.username ?? '',
      fullName: profile?.full_name ?? 'مستخدم رَواق',
      avatarPath: profile?.avatar_path ?? null,
      role: (profile?.role as UserRole | undefined) ?? 'user',
      gender: (profile?.gender as Gender | null | undefined) ?? null,
      usernameChangedAt: profile?.username_changed_at ?? null,
      seenHints: Array.isArray(profile?.seen_hints) ? profile.seen_hints : [],
      isSuspended: active,
      suspendedUntil: until,
      suspendReason: profile?.suspend_reason ?? null,
    },
    notifications:
      typeof notificationsResult.data === 'number' ? notificationsResult.data : 0,
    messages: typeof messagesResult.data === 'number' ? messagesResult.data : 0,
  }
}

/** بيانات الجلسة المختصرة المستخدمة في الشريط الجانبي */
export async function getSessionUser(): Promise<{
  id: string
  username: string
  fullName: string
  avatarPath: string | null
  role: UserRole
  gender: Gender | null
  usernameChangedAt: string | null
  seenHints: string[]
  isSuspended: boolean
  suspendedUntil: string | null
  suspendReason: string | null
} | null> {
  // لا نبني sesiones قبل ضبط المتغيرات — تُعرض صفحة الإعداد بدل الانهيار
  if (missingEnvVars().length > 0) return null

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: accountRows } = await supabase.rpc('get_my_account_state')
  const profile = accountRows?.[0] ?? null

  const until = profile?.suspended_until ?? null
  const active = Boolean(profile?.is_suspended) && (!until || new Date(until).getTime() > Date.now())

  return {
    id: user.id,
    username: profile?.username ?? '',
    fullName: profile?.full_name ?? 'مستخدم رَواق',
    avatarPath: profile?.avatar_path ?? null,
    role: (profile?.role as UserRole | undefined) ?? 'user',
    gender: (profile?.gender as Gender | null | undefined) ?? null,
    usernameChangedAt: profile?.username_changed_at ?? null,
    seenHints: Array.isArray(profile?.seen_hints) ? profile.seen_hints : [],
    isSuspended: active,
    suspendedUntil: until,
    suspendReason: profile?.suspend_reason ?? null,
  }
}

/** عدّادات الشارات */
export async function getUnreadCounts(): Promise<{ notifications: number; messages: number }> {
  if (missingEnvVars().length > 0) return { notifications: 0, messages: 0 }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { notifications: 0, messages: 0 }

  const [notifications, messages] = await Promise.all([
    supabase.rpc('get_unread_notification_count'),
    supabase.rpc('get_unread_dm_count'),
  ])

  return {
    notifications: typeof notifications.data === 'number' ? notifications.data : 0,
    messages: typeof messages.data === 'number' ? messages.data : 0,
  }
}
