'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'
import { screenText } from '@/lib/moderation'
import { REPORT_CATEGORIES, type ReportCategory } from '@/lib/report-categories'

/** الإبلاغ عن تدوينة (مرة واحدة لكل حساب وتدوينة) */
export async function reportPostAction(
  postId: string,
  category: ReportCategory,
  notes: string,
): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للإبلاغ.')

  const trimmedNotes = notes.trim().slice(0, 500)

  const notesCheck = screenText(trimmedNotes)
  if (!notesCheck.ok) {
    return actionFail(notesCheck.message ?? 'الملاحظات تخالف ميثاق رَواق الأخلاقي.')
  }

  const { data: existing } = await supabase
    .from('reports')
    .select('id')
    .eq('reporter_id', user.id)
    .eq('post_id', postId)
    .eq('status', 'open')
    .maybeSingle()

  if (existing) {
    return actionFail('لقد أبلغت عن هذه التدوينة مسبقاً؛ شكراً لمشاركتك.')
  }

  // 5 بلاغات مقبولة كل ساعة
  if (!(await consumeRateLimit(`report:${user.id}`, 3600, 5))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { error } = await supabase.from('reports').insert({
    reporter_id: user.id,
    post_id: postId,
    category,
    notes: trimmedNotes,
  })

  if (error) {
    if (error.code === '23505') {
      return actionFail('لقد أبلغت عن هذه التدوينة مسبقاً؛ شكراً لمشاركتك.')
    }
    if (error.code === '22023') {
      return actionFail('تعذّر إرسال البلاغ.')
    }
    return actionFail('تعذّر إرسال البلاغ؛ يرجى المحاولة مجدداً.')
  }

  revalidatePath('/', 'layout')
  return actionOk(null, 'تم استلام بلاغك؛ شكراً لمساعدتك في حجز رَواق نظيف.')
}

/** الإبلاغ عن حساب */
export async function reportUserAction(
  profileId: string,
  category: ReportCategory,
  notes: string,
): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للإبلاغ.')
  if (profileId === user.id) return actionFail('لا يمكنك الإبلاغ عن حسابك.')

  const trimmedNotes = notes.trim().slice(0, 500)
  const notesCheck = screenText(trimmedNotes)
  if (!notesCheck.ok) {
    return actionFail(notesCheck.message ?? 'الملاحظات تخالف ميثاق رَواق الأخلاقي.')
  }

  const { data: existing } = await supabase
    .from('reports')
    .select('id')
    .eq('reporter_id', user.id)
    .eq('reported_user_id', profileId)
    .eq('status', 'open')
    .maybeSingle()

  if (existing) {
    return actionFail('لقد أبلغت عن هذا الحساب مسبقاً؛ شكراً لمشاركتك.')
  }

  // 5 بلاغات مقبولة كل ساعة
  if (!(await consumeRateLimit(`report:${user.id}`, 3600, 5))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { error } = await supabase.from('reports').insert({
    reporter_id: user.id,
    reported_user_id: profileId,
    category,
    notes: trimmedNotes,
  })

  if (error) {
    if (error.code === '23505') {
      return actionFail('لقد أبلغت عن هذا الحساب مسبقاً؛ شكراً لمشاركتك.')
    }
    return actionFail('تعذّر إرسال البلاغ؛ يرجى المحاولة مجدداً.')
  }

  return actionOk(null, 'تم استلام بلاغك؛ شكراً لمساعدتك في حجز رَواق نظيف.')
}

/** حظر حساب */
export async function blockUserAction(profileId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للحظر.')
  if (profileId === user.id) return actionFail('لا يمكنك حظر حسابك.')

  const { data: existing } = await supabase
    .from('user_blocks')
    .select('blocker_id')
    .eq('blocker_id', user.id)
    .eq('blocked_id', profileId)
    .maybeSingle()

  if (existing) {
    return actionOk(null, 'الحساب محظور مسبقاً.')
  }

  const { error } = await supabase
    .from('user_blocks')
    .insert({ blocker_id: user.id, blocked_id: profileId })

  if (error) {
    if (error.code === '23505') return actionOk(null, 'الحساب محظور مسبقاً.')
    return actionFail('تعذّر الحظر؛ يرجى المحاولة مجدداً.')
  }

  revalidatePath('/', 'layout')
  return actionOk(null, 'تم حظر الحساب.')
}

/** رفع الحظر */
export async function unblockUserAction(profileId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_id', user.id)
    .eq('blocked_id', profileId)

  if (error) return actionFail('تعذّر رفع الحظر.')

  revalidatePath('/settings', 'layout')
  return actionOk(null, 'تم رفع الحظر.')
}
