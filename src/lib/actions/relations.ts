'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'
import { screenText } from '@/lib/moderation'
import type { ReportCategory } from '@/lib/report-categories'

/** كتم حساب: خاص بالكاتم، ولا يلغي المتابعة ولا يرسل إشعاراً. */
export async function muteUserAction(profileId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للكتم.')
  if (profileId === user.id) return actionFail('لا يمكنك كتم حسابك.')

  const { error } = await supabase.from('user_mutes').insert({ muter_id: user.id, muted_id: profileId })
  if (error && error.code !== '23505') return actionFail('تعذّر كتم الحساب؛ يرجى المحاولة مجدداً.')
  revalidatePath('/', 'layout')
  return actionOk(null, 'تم كتم الحساب؛ لن تظهر تدويناته وإشعاراته لك.')
}

export async function unmuteUserAction(profileId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')
  const { error } = await supabase
    .from('user_mutes').delete().eq('muter_id', user.id).eq('muted_id', profileId)
  if (error) return actionFail('تعذّر إلغاء الكتم.')
  revalidatePath('/', 'layout')
  return actionOk(null, 'تم إلغاء الكتم.')
}

/** الإبلاغ عن ستوري. */
export async function reportStoryAction(
  storyId: string,
  category: ReportCategory,
  notes: string,
): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للإبلاغ.')

  const trimmedNotes = notes.trim().slice(0, 500)
  const notesCheck = screenText(trimmedNotes)
  if (!notesCheck.ok) return actionFail(notesCheck.message ?? 'الملاحظات تخالف ميثاق رَواق.')

  const { data: existing } = await supabase
    .from('reports').select('id').eq('reporter_id', user.id).eq('story_id', storyId).eq('status', 'open').maybeSingle()
  if (existing) return actionFail('لقد أبلغت عن هذه القصة مسبقاً؛ شكراً لمشاركتك.')

  if (!(await consumeRateLimit(`report:${user.id}`, 3600, 5))) return actionFail(RATE_LIMIT_MESSAGE)

  const { error } = await supabase.from('reports').insert({
    reporter_id: user.id, story_id: storyId, category, notes: trimmedNotes,
  })
  if (error) {
    if (error.code === '23505') return actionFail('لقد أبلغت عن هذه القصة مسبقاً؛ شكراً لمشاركتك.')
    return actionFail('تعذّر إرسال البلاغ؛ يرجى المحاولة مجدداً.')
  }
  return actionOk(null, 'تم استلام بلاغك؛ شكراً لمساعدتك في حجز رَواق نظيف.')
}
