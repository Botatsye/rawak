import { notFound } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import type { UserRole } from '@/lib/database.types'

export interface AccountState {
  userId: string
  role: UserRole
  isSuspended: boolean
  suspendedUntil: string | null
  suspendReason: string | null
}

/** حالة الحساب الحالية مع الإيقاف الفعلي (المنتهي لا يُعدّ إيقافاً). */
export async function getAccountState(): Promise<AccountState | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: accountRows } = await supabase.rpc('get_my_account_state')
  const data = accountRows?.[0] ?? null

  const until = data?.suspended_until ?? null
  const active = Boolean(data?.is_suspended) && (!until || new Date(until).getTime() > Date.now())

  return {
    userId: user.id,
    role: (data?.role as UserRole | undefined) ?? 'user',
    isSuspended: active,
    suspendedUntil: until,
    suspendReason: data?.suspend_reason ?? null,
  }
}

export function isStaffRole(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'moderator'
}

export function suspensionText(state: Pick<AccountState, 'suspendReason' | 'suspendedUntil'>): string {
  const reason = state.suspendReason?.trim() || 'مخالفة ميثاق رَواق'
  const until = state.suspendedUntil
    ? ` حتى ${new Date(state.suspendedUntil).toLocaleDateString('ar-LY', { dateStyle: 'medium' })}`
    : ' بصفة دائمة'
  return `الحساب موقوف${until}. السبب: ${reason}`
}

/** حارس صفحات الإشراف: غير المخوّل يحصل على 404 دون كشف المسار. */
export async function requireStaffPage(): Promise<AccountState> {
  const state = await getAccountState()
  if (!state || !isStaffRole(state.role)) notFound()
  return state
}

/** حارس إجراءات الإشراف: يعيد الحالة أو null. */
export async function requireStaffAction(): Promise<AccountState | null> {
  const state = await getAccountState()
  if (!state || !isStaffRole(state.role)) return null
  return state
}
