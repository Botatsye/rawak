'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'

/** تعليم إشعار واحد كمقروء */
export async function markNotificationReadAction(notificationId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', user.id)

  if (error) return actionFail('تعذّر تحديث الإشعار.')

  revalidatePath('/notifications', 'layout')
  return actionOk(null)
}

/** تحديد كل الإشعارات كمقروءة */
export async function markAllNotificationsReadAction(): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false)

  if (error) return actionFail('تعذّر تحديث الإشعارات.')

  revalidatePath('/notifications', 'layout')
  return actionOk(null)
}
