'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { requireStaffAction } from '@/lib/actions/guards'
import type { UserRole } from '@/lib/database.types'

function errorMessage(error: { message?: string } | null, fallback: string): string {
  const text = error?.message ?? ''
  if (text.includes('آخر مدير')) return 'لا يمكن سحب صلاحية آخر مدير.'
  if (text.includes('صلاحية')) return 'لا تملك صلاحية هذا الإجراء.'
  return fallback
}

export async function adminSyncCountersAction(): Promise<ActionResult<null>> {
  if (!(await requireStaffAction())) return actionFail('غير مصرّح.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('reconcile_all_counters')
  if (error) return actionFail(errorMessage(error, 'تعذّرت مزامنة العدّادات.'))
  revalidatePath('/', 'layout')
  return actionOk(null, 'تمت مزامنة جميع العدّادات مع البيانات الفعلية.')
}

export async function adminModerateReportAction(input: {
  reportId: string
  action: 'dismiss' | 'resolve' | 'hide' | 'delete' | 'suspend_user'
  reason: string
  until?: string | null
}): Promise<ActionResult<null>> {
  if (!(await requireStaffAction())) return actionFail('غير مصرّح.')
  const reason = input.reason.trim()
  if (!reason) return actionFail('اكتب سبب الإجراء ليُسجّل في سجل الإشراف.')

  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_moderate_report', {
    p_report_id: input.reportId,
    p_action: input.action,
    p_reason: reason,
    p_until: input.until ?? null,
  })
  if (error) return actionFail(errorMessage(error, 'تعذّر تنفيذ الإجراء على البلاغ.'))

  revalidatePath('/admin', 'layout')
  revalidatePath('/', 'layout')
  const labels: Record<string, string> = {
    dismiss: 'تم رفض البلاغ.',
    resolve: 'تم وسم البلاغ كمحلول.',
    hide: 'تم إخفاء المحتوى.',
    delete: 'تم حذف المحتوى.',
    suspend_user: 'تم إيقاف الحساب.',
  }
  return actionOk(null, labels[input.action])
}

export async function adminSetSuspensionAction(input: {
  userId: string
  until: string | null
  reason: string
}): Promise<ActionResult<null>> {
  if (!(await requireStaffAction())) return actionFail('غير مصرّح.')
  if (!input.reason.trim()) return actionFail('سبب الإيقاف مطلوب.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_set_suspension', {
    p_user: input.userId,
    p_until: input.until,
    p_reason: input.reason.trim(),
  })
  if (error) return actionFail(errorMessage(error, 'تعذّر إيقاف الحساب.'))
  revalidatePath('/admin', 'layout')
  revalidatePath('/', 'layout')
  return actionOk(null, 'تم إيقاف الحساب.')
}

export async function adminClearSuspensionAction(userId: string): Promise<ActionResult<null>> {
  if (!(await requireStaffAction())) return actionFail('غير مصرّح.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_clear_suspension', {
    p_user: userId,
    p_reason: 'رفع الإيقاف من لوحة الإشراف',
  })
  if (error) return actionFail(errorMessage(error, 'تعذّر رفع الإيقاف.'))
  revalidatePath('/admin', 'layout')
  revalidatePath('/', 'layout')
  return actionOk(null, 'تم رفع الإيقاف.')
}

export async function adminSetRoleAction(input: {
  userId: string
  role: UserRole
  reason?: string
}): Promise<ActionResult<null>> {
  if (!(await requireStaffAction())) return actionFail('غير مصرّح.')
  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_set_role', {
    p_user: input.userId,
    p_role: input.role,
    p_reason: input.reason?.trim() || 'تغيير الدور من لوحة الإشراف',
  })
  if (error) return actionFail(errorMessage(error, 'تعذّر تغيير الدور.'))
  revalidatePath('/admin', 'layout')
  return actionOk(null, 'تم تغيير الدور.')
}
