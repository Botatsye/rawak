'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { notifyPush } from '@/lib/push/notify'

/** تبديل الإعجاب */
export async function toggleLikeAction(
  postId: string,
): Promise<ActionResult<{ liked: boolean; likeCount: number }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للإعجاب.')

  const { data: post } = await supabase
    .from('posts')
    .select('id, author_id, body, like_count, hidden')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return actionFail('التدوينة لم تعد متاحة.')
  if (post.hidden) return actionFail('لا يمكن الإعجاب على تدوينة مخفية.')

  const { data: existing } = await supabase
    .from('likes')
    .select('post_id')
    .eq('post_id', postId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', user.id)
    if (error) return actionFail('تعذّر إلغاء الإعجاب.')
    revalidatePath('/', 'layout')
    const { data: fresh } = await supabase
      .from('posts')
      .select('like_count')
      .eq('id', postId)
      .maybeSingle()
    return actionOk({
      liked: false,
      likeCount: fresh?.like_count ?? Math.max(0, post.like_count - 1),
    })
  }

  const { error } = await supabase.from('likes').insert({ post_id: postId, user_id: user.id })
  if (error) {
    if (error.code === '23505') {
      return actionOk({ liked: true, likeCount: post.like_count })
    }
    return actionFail('تعذّر تسجيل الإعجاب.')
  }

  revalidatePath('/', 'layout')
  const { data: fresh } = await supabase
    .from('posts')
    .select('like_count')
    .eq('id', postId)
    .maybeSingle()

  await notifyPush(supabase, {
    userId: post.author_id,
    actorId: user.id,
    kind: 'like',
    url: `/post/${postId}`,
    snippet: post.body,
    tag: `post-${postId}`,
  })

  return actionOk({ liked: true, likeCount: fresh?.like_count ?? post.like_count + 1 })
}

/** تبديل الحفظ */
export async function toggleBookmarkAction(
  postId: string,
): Promise<ActionResult<{ bookmarked: boolean }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للحفظ.')

  const { data: post } = await supabase
    .from('posts')
    .select('id, hidden')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return actionFail('التدوينة لم تعد متاحة.')
  if (post.hidden) return actionFail('لا يمكن حفظ تدوينة مخفية.')

  const { data: existing } = await supabase
    .from('bookmarks')
    .select('post_id')
    .eq('post_id', postId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase
      .from('bookmarks')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', user.id)
    if (error) return actionFail('تعذّر إزالة التدوينة من المحفوظات.')
    revalidatePath('/bookmarks', 'layout')
    return actionOk({ bookmarked: false })
  }

  const { error } = await supabase.from('bookmarks').insert({ post_id: postId, user_id: user.id })
  if (error) {
    if (error.code === '23505') return actionOk({ bookmarked: true })
    return actionFail('تعذّر حفظ التدوينة.')
  }

  revalidatePath('/bookmarks', 'layout')
  return actionOk({ bookmarked: true })
}

/** تبديل المتابعة */
export async function toggleFollowAction(
  profileId: string,
): Promise<ActionResult<{ following: boolean; followerCount: number }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للمتابعة.')

  if (profileId === user.id) return actionFail('لا يمكنك متابعة حسابك.')

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, follower_count')
    .eq('id', profileId)
    .maybeSingle()

  if (!profile) return actionFail('الحساب لم يعد متاحاً.')

  const { data: existing } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', user.id)
    .eq('following_id', profileId)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', user.id)
      .eq('following_id', profileId)
    if (error) return actionFail('تعذّر إلغاء المتابعة.')
    revalidatePath('/', 'layout')
    const { data: fresh } = await supabase
      .from('profiles')
      .select('follower_count')
      .eq('id', profileId)
      .maybeSingle()
    return actionOk({
      following: false,
      followerCount: fresh?.follower_count ?? Math.max(0, profile.follower_count - 1),
    })
  }

  const { error } = await supabase.from('follows').insert({
    follower_id: user.id,
    following_id: profileId,
  })

  if (error) {
    if (error.code === '23505') {
      return actionOk({ following: true, followerCount: profile.follower_count })
    }
    // رفض سياسة الأمان: نميّز بين «حظر قائم» و«فشل عام» لعرض سبب واضح
    if (error.code === '42501' || error.message.includes('row-level security')) {
      const { data: allowed } = await supabase.rpc('is_follow_allowed', { p_other: profileId })
      if (allowed === false) {
        return actionFail('لا يمكن متابعة هذا الحساب بسبب حظر قائم.')
      }
    }
    return actionFail('تعذّرت المتابعة.')
  }

  revalidatePath('/', 'layout')
  const { data: fresh } = await supabase
    .from('profiles')
    .select('follower_count')
    .eq('id', profileId)
    .maybeSingle()

  await notifyPush(supabase, {
    userId: profileId,
    actorId: user.id,
    kind: 'follow',
    tag: `follow-${user.id}`,
  })

  return actionOk({
    following: true,
    followerCount: fresh?.follower_count ?? profile.follower_count + 1,
  })
}
