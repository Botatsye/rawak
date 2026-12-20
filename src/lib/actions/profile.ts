'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { screenFields } from '@/lib/moderation'
import { isMissingSchemaError } from '@/lib/data/engagement'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'

/** تحديث بيانات الملف الشخصي (مع فحص أخلاقي للنص) */
export async function updateProfileAction(input: {
  fullName: string
  bio: string
}): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const fullName = input.fullName.trim()
  const bio = input.bio.trim()

  if (fullName.length < 2 || fullName.length > 80) {
    return actionFail('الاسم الكامل مطلوب (من حرفين إلى 80 حرفاً).')
  }
  if (bio.length > 200) {
    return actionFail('النبذة تتجاوز 200 حرف.')
  }

  const moderation = screenFields([
    { label: 'الاسم الكامل', value: fullName },
    { label: 'النبذة', value: bio },
  ])
  if (!moderation.ok) {
    return actionFail(moderation.message ?? 'المحتوى يخالف ميثاق رَواق الأخلاقي.')
  }

  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, bio })
    .eq('id', user.id)

  if (error) {
    if (error.code === '22023') {
      return actionFail('المحتوى يخالف ميثاق رَواق الأخلاقي.')
    }
    return actionFail('تعذّر تحديث الملف الشخصي.')
  }

  revalidatePath('/', 'layout')
  return actionOk(null, 'تم تحديث الملف الشخصي.')
}

/** تحديث سياسة خصوصية الرسائل الخاصة */
export async function updateDmPrivacyAction(
  privacy: 'following_only' | 'everyone' | 'closed',
): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { error } = await supabase.from('profiles').update({ dm_privacy: privacy }).eq('id', user.id)

  if (error) return actionFail('تعذّر تحديث الإعدادات.')

  revalidatePath('/settings', 'layout')
  return actionOk(null, 'تم تحديث خصوصية الرسائل الخاصة.')
}

/** حفظ مسار الصورة (صورة شخصية أو غلاف) في الملف الشخصي */
export async function updateMediaPathAction(
  kind: 'avatar' | 'cover',
  path: string | null,
): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  if (path && !path.startsWith(`${user.id}/`)) {
    return actionFail('تعذّر التحقق من الملف المرفوع.')
  }

  const { error } =
    kind === 'avatar'
      ? await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id)
      : await supabase.from('profiles').update({ cover_path: path }).eq('id', user.id)

  if (error) return actionFail('تعذّر حفظ الصورة.')

  revalidatePath('/', 'layout')
  return actionOk(null, 'تم حفظ الصورة.')
}

/** تغيير اسم المستخدم عبر دالة RPC (بدون service role key) */
export async function changeUsernameAction(
  rawUsername: string,
): Promise<ActionResult<{ username: string; usernameChangedAt: string | null }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data, error } = await supabase.rpc('change_username', {
    p_new_username: rawUsername,
  })

  if (error) {
    if (isMissingSchemaError(error)) {
      return actionFail('ميزة تغيير اسم المستخدم تحتاج تطبيق sql/014_phase4_features.sql على القاعدة.')
    }
    const message = error.message || 'تعذّر تغيير اسم المستخدم.'
    return actionFail(message)
  }

  const row = Array.isArray(data) ? data[0] : data
  const username = (row?.username as string | undefined) ?? null
  if (!username) {
    return actionFail('تعذّر تغيير اسم المستخدم.')
  }
  const changedAt = (row?.username_changed_at as string | null | undefined) ?? null

  try {
    await supabase.auth.refreshSession()
  } catch {
    // تجاهل: التوجيه سيُحدّث الجلسة
  }

  revalidatePath('/', 'layout')
  return actionOk(
    { username, usernameChangedAt: changedAt },
    'تم تغيير اسم المستخدم بنجاح.',
  )
}
