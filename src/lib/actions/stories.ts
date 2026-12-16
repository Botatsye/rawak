'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { screenText } from '@/lib/moderation'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'
import { sendMessageAction } from '@/lib/actions/messages'

const CAPTION_LIMIT = 280
const STORY_BUCKET = 'stories'

/**
 * نشر قصة جديدة بعد رفع الصورة المصدَّرة من محرّر Canvas.
 * mediaPath يجب أن يكون داخل مجلد المستخدم — تفرضه سياسات التخزين أيضاً.
 */
export async function createStoryAction(input: {
  mediaPath: string
  caption?: string
}): Promise<ActionResult<{ storyId: string; mediaPath: string; createdAt: string; expiresAt: string }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول لنشر قصة.')

  const mediaPath = input.mediaPath.trim()
  if (!mediaPath) return actionFail('لم تُرفع صورة القصة.')

  // المسار محصور في مجلد المستخدم: لا يمكن الإشارة إلى ملف شخص آخر
  if (!mediaPath.startsWith(`${user.id}/`) || mediaPath.includes('..')) {
    return actionFail('مسار الصورة غير صالح.')
  }

  const caption = (input.caption ?? '').trim()
  if (caption.length > CAPTION_LIMIT) {
    return actionFail(`نص القصة أطول من الحد المسموح (${CAPTION_LIMIT} حرفاً).`)
  }

  const moderation = screenText(caption)
  if (!moderation.ok) return actionFail(moderation.message ?? 'القصة تخالف ميثاق رَواق.')

  // 12 قصة كل ساعة
  if (!(await consumeRateLimit(supabase, `story:${user.id}`, 3600, 12))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { data, error } = await supabase
    .from('stories')
    .insert({ user_id: user.id, media_url: mediaPath, caption })
    .select('id, created_at, expires_at')
    .single()

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') {
      return actionFail('نظام القصص غير مُهيأ بعد في قاعدة البيانات.')
    }
    return actionFail('تعذّر نشر القصة؛ تحقّق من اتصالك ثم أعد المحاولة.')
  }

  revalidatePath('/')
  return actionOk({
    storyId: data.id,
    mediaPath,
    createdAt: data.created_at,
    expiresAt: data.expires_at,
  })
}

/** حذف قصة: للمالك فقط، مع حذف الملف من التخزين. */
export async function deleteStoryAction(storyId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data: story } = await supabase
    .from('stories')
    .select('id, user_id, media_url')
    .eq('id', storyId)
    .maybeSingle()

  if (!story) return actionFail('القصة لم تعد متاحة.')
  if (story.user_id !== user.id) return actionFail('لا تملك صلاحية حذف هذه القصة.')

  const { error } = await supabase.from('stories').delete().eq('id', storyId)
  if (error) return actionFail('تعذّر حذف القصة؛ أعد المحاولة.')

  const path = story.media_url
  if (path && path.startsWith(`${user.id}/`)) {
    await supabase.storage.from(STORY_BUCKET).remove([path])
  }

  revalidatePath('/')
  return actionOk(null)
}

/** تسجيل مشاهدة قصة للمستخدم الحالي (مرة واحدة لكل قصة). */
export async function recordStoryViewAction(storyId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { error } = await supabase
    .from('story_views')
    .upsert(
      { story_id: storyId, viewer_id: user.id },
      { onConflict: 'story_id,viewer_id', ignoreDuplicates: true },
    )

  if (error) return actionFail('تعذّر تسجيل المشاهدة.')
  return actionOk(null)
}

export interface StoryViewer {
  id: string
  username: string
  full_name: string
  avatar_path: string | null
  is_verified: boolean
  viewed_at: string
}

/** قائمة مشاهدي قصة — لصاحبها فقط (تفرضها سياسة القراءة). */
export async function fetchStoryViewersAction(
  storyId: string,
): Promise<ActionResult<StoryViewer[]>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data: views, error } = await supabase
    .from('story_views')
    .select('viewer_id, viewed_at')
    .eq('story_id', storyId)
    .order('viewed_at', { ascending: false })
    .limit(100)

  if (error) return actionFail('تعذّر تحميل المشاهدين.')

  const rows = views ?? []
  if (rows.length === 0) return actionOk([])

  const ids = Array.from(new Set(rows.map((row) => row.viewer_id)))
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username, full_name, avatar_path, is_verified')
    .in('id', ids)

  const map = new Map((profiles ?? []).map((profile) => [profile.id, profile]))

  return actionOk(
    rows.map((row) => {
      const profile = map.get(row.viewer_id)
      return {
        id: row.viewer_id,
        username: profile?.username ?? 'مستخدم',
        full_name: profile?.full_name ?? 'مستخدم رَواق',
        avatar_path: profile?.avatar_path ?? null,
        is_verified: profile?.is_verified ?? false,
        viewed_at: row.viewed_at,
      }
    }),
  )
}

/** إرسال رد سريع على قصة كرسالة خاصة لصاحبها. */
export async function replyToStoryAction(
  storyId: string,
  body: string,
): Promise<ActionResult<{ messageId: string; createdAt: string }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للرد.')

  const { data: story } = await supabase
    .from('stories')
    .select('id, user_id')
    .eq('id', storyId)
    .maybeSingle()

  if (!story) return actionFail('القصة لم تعد متاحة.')
  if (story.user_id === user.id) return actionFail('لا يمكنك الرد على قصتك.')

  const { data: conversationId, error } = await supabase.rpc('open_conversation', {
    p_other: story.user_id,
  })

  if (error) return actionFail('تعذّر فتح محادثة مع صاحب القصة.')

  return sendMessageAction(String(conversationId), body)
}
