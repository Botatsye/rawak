'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { screenText, MEDIA_LIMITS } from '@/lib/moderation'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'
import { isMissingSchemaError } from '@/lib/data/engagement'
import { extractMentionedUsernames, notifyPush } from '@/lib/push/notify'
import type { PollOptionView } from '@/lib/database.types'
import {
  EDIT_WINDOW_MS,
  MAX_THREAD_PARTS,
  POLL_DURATIONS,
  type CreatePollInput,
  type CreatePostInput,
  type CreateThreadInput,
  type CreatedPost,
} from '@/lib/post-schema'

/** إنشاء تدوينة أو رد (مع فحص أخلاقي إلزامي قبل الحفظ) */
export async function createPostAction(input: CreatePostInput): Promise<ActionResult<CreatedPost>> {
  const body = (input.body ?? '').trim()
  const mediaPaths = (input.mediaPaths ?? []).filter(Boolean)
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return actionFail('يلزم تسجيل الدخول لنشر تدوينة.')
  }

  if (!body && mediaPaths.length === 0) {
    return actionFail('لا يمكن نشر تدوينة فارغة.')
  }

  if (body.length > 500) {
    return actionFail('تجاوزت التدوينة الحد المسموح (500 حرف).')
  }

  if (mediaPaths.length > MEDIA_LIMITS.maxImagesPerPost) {
    return actionFail(`يمكن إرفاق ${MEDIA_LIMITS.maxImagesPerPost} صور كحد أقصى.`)
  }

  // كل المسارات يجب أن تكون داخل مساحة المستخدم الخاصة
  for (const path of mediaPaths) {
    if (!path.startsWith(`${user.id}/`)) {
      return actionFail('تعذّر التحقق من أحد الوسوم المرفقة.')
    }
  }

  // 10 تدوينات/ردود كل 5 دقائق لكل حساب (بعد التحقق المحلي، حتى لا تُستهلك على مدخل خاطئ)
  if (!(await consumeRateLimit(`post:${user.id}`, 300, 10))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const moderation = screenText(body)
  if (!moderation.ok) {
    return actionFail(moderation.message ?? 'المحتوى يخالف ميثاق رَواق الأخلاقي.')
  }

  // التحقق من صحة الوالد (إن كان رداً)
  let parentAuthorId: string | null = null
  if (input.parentId) {
    const { data: parent } = await supabase
      .from('posts')
      .select('id, author_id, hidden, comments_disabled')
      .eq('id', input.parentId)
      .maybeSingle()

    if (!parent) {
      return actionFail('التدوينة الأصلية لم تعد متاحة.')
    }
    if (parent.hidden) {
      return actionFail('لا يمكن الرد على تدوينة مخفية.')
    }
    if (parent.comments_disabled) {
      return actionFail('التعليقات مغلقة على هذه التدوينة.')
    }
    parentAuthorId = parent.author_id
  }

  // التحقق من صحة التدوينة المُعاد نشرها
  if (input.repostOfId) {
    const { data: original } = await supabase
      .from('posts')
      .select('id, hidden')
      .eq('id', input.repostOfId)
      .maybeSingle()

    if (!original || original.hidden) {
      return actionFail('التدوينة المُعاد نشرها لم تعد متاحة.')
    }
  }

  // التحقق من صحة التدوينة المقتبَسة
  const quotedPostId = input.quotedPostId ?? null
  if (quotedPostId) {
    if (quotedPostId === input.repostOfId) {
      return actionFail('لا يمكن اقتباس تدوينة مُعاد نشرها في الوقت نفسه.')
    }
    const { data: quoted, error: quotedError } = await supabase
      .from('posts')
      .select('id, hidden')
      .eq('id', quotedPostId)
      .maybeSingle()

    if (quotedError) {
      if (isMissingSchemaError(quotedError)) {
        return actionFail('ميزة الاقتباس تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.')
      }
      return actionFail('تعذّر التحقق من التدوينة المقتبَسة.')
    }
    if (!quoted || quoted.hidden) {
      return actionFail('التدوينة المقتبَسة لم تعد متاحة.')
    }
    if (!body) return actionFail('اكتب تعليقاً مع الاقتباس.')
  }

  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: user.id,
      body,
      media_paths: mediaPaths,
      parent_id: input.parentId ?? null,
      repost_of_id: input.repostOfId ?? null,
      quoted_post_id: quotedPostId,
      comments_disabled: input.commentsDisabled === true,
    })
    .select('id')
    .single()

  if (error) {
    if (error.code === '22023') {
      return actionFail('المحتوى يخالف ميثاق رَواق الأخلاقي.')
    }
    if (error.code === '23505') {
      return actionFail('تعذّر الحفظ: تدوينة مكرّرة.')
    }
    if (isMissingSchemaError(error)) {
      return actionFail('ميزة الاقتباس تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.')
    }
    return actionFail('تعذّر نشر التدوينة؛ يرجى المحاولة مجدداً.')
  }

  if (input.poll) {
    const pollError = await createPollForPost(supabase, data.id, input.poll)
    if (pollError) {
      await supabase.from('posts').delete().eq('id', data.id)
      return actionFail(pollError)
    }
  }

  // إشعارات الدفع: الرد على صاحب التدوينة، ثم الإشارات بـ@
  const mentionNames = extractMentionedUsernames(body)
  let mentionTargets: { id: string; username: string; full_name: string }[] = []

  if (mentionNames.length > 0) {
    const { data: mentioned } = await supabase
      .from('profiles')
      .select('id, username, full_name')
      .in('username', mentionNames)
    mentionTargets = mentioned ?? []
  }

  if (parentAuthorId || mentionTargets.length > 0) {
    const { data: actor } = await supabase
      .from('profiles')
      .select('username, full_name')
      .eq('id', user.id)
      .maybeSingle()
    const actorInfo = actor ?? null

    if (parentAuthorId) {
      await notifyPush(supabase, {
        userId: parentAuthorId,
        actorId: user.id,
        kind: 'reply',
        url: `/post/${data.id}`,
        snippet: body,
        tag: `post-${data.id}`,
        actor: actorInfo,
      })
    }

    for (const target of mentionTargets) {
      if (target.id === parentAuthorId) continue
      await notifyPush(supabase, {
        userId: target.id,
        actorId: user.id,
        kind: 'mention',
        url: `/post/${data.id}`,
        snippet: body,
        tag: `mention-${data.id}`,
        actor: actorInfo,
      })
    }
  }

  revalidatePath('/', 'layout')

  return actionOk({ postId: data.id }, 'تم نشر التدوينة.')
}

/** إنشاء استطلاع لتدوينة، مع تحقق كامل من الخيارات. يعيد رسالة خطأ أو null. */
async function createPollForPost(
  supabase: Awaited<ReturnType<typeof createClient>>,
  postId: string,
  poll: CreatePollInput,
): Promise<string | null> {
  const options = (poll.options ?? []).map((option) => option.trim()).filter(Boolean)

  if (options.length < 2 || options.length > 4) {
    return 'الاستطلاع يحتاج من خيارين إلى أربعة خيارات.'
  }
  if (options.some((option) => option.length > 60)) {
    return 'كل خيار في الاستطلاع 60 حرفاً كحد أقصى.'
  }
  if (new Set(options).size !== options.length) {
    return 'خيارات الاستطلاع يجب أن تكون مختلفة.'
  }

  for (const option of options) {
    const moderation = screenText(option)
    if (!moderation.ok) return moderation.message ?? 'أحد الخيارات يخالف ميثاق رَواق.'
  }

  const duration = POLL_DURATIONS.includes(poll.durationHours) ? poll.durationHours : 24
  const expiresAt = new Date(Date.now() + duration * 60 * 60 * 1000).toISOString()

  const { data: pollRow, error: pollError } = await supabase
    .from('polls')
    .insert({ post_id: postId, expires_at: expiresAt })
    .select('id')
    .single()

  if (pollError) {
    if (isMissingSchemaError(pollError)) {
      return 'ميزة الاستطلاعات تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.'
    }
    return 'تعذّر إنشاء الاستطلاع.'
  }

  const { error: optionsError } = await supabase.from('poll_options').insert(
    options.map((label, index) => ({ poll_id: pollRow.id, label, position: index })),
  )

  if (optionsError) return 'تعذّر حفظ خيارات الاستطلاع.'
  return null
}

/** نشر سلسلة مترابطة (2..6 أجزاء) مع تراجع آمن عند فشل أي جزء */
export async function createThreadAction(
  input: CreateThreadInput,
): Promise<ActionResult<{ postId: string; parts: number }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول لنشر سلسلة.')

  const parts = (input.parts ?? []).map((part) => (part ?? '').trim())
  const mediaPaths = (input.mediaPaths ?? []).filter(Boolean)

  if (parts.length < 2) return actionFail('السلسلة تحتاج جزأين على الأقل.')
  if (parts.length > MAX_THREAD_PARTS) {
    return actionFail(`السلسلة تقبل ${MAX_THREAD_PARTS} أجزاء كحد أقصى.`)
  }
  if (parts.some((part) => part.length === 0)) {
    return actionFail('لا يمكن ترك جزء من السلسلة فارغاً.')
  }
  if (parts.some((part) => part.length > 500)) {
    return actionFail('تجاوز أحد أجزاء السلسلة الحد المسموح (500 حرف).')
  }
  if (mediaPaths.length > MEDIA_LIMITS.maxImagesPerPost) {
    return actionFail(`يمكن إرفاق ${MEDIA_LIMITS.maxImagesPerPost} صور كحد أقصى.`)
  }
  for (const path of mediaPaths) {
    if (!path.startsWith(`${user.id}/`)) {
      return actionFail('تعذّر التحقق من أحد الوسوم المرفقة.')
    }
  }

  for (const part of parts) {
    const moderation = screenText(part)
    if (!moderation.ok) return actionFail(moderation.message ?? 'المحتوى يخالف ميثاق رَواق الأخلاقي.')
  }

  if (!(await consumeRateLimit(`post:${user.id}`, 300, 10))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { data: root, error: rootError } = await supabase
    .from('posts')
    .insert({
      author_id: user.id,
      body: parts[0],
      media_paths: mediaPaths,
      thread_position: 1,
    })
    .select('id')
    .single()

  if (rootError) {
    if (rootError.code === '22023') {
      return actionFail('المحتوى يخالف ميثاق رَواق الأخلاقي.')
    }
    if (isMissingSchemaError(rootError)) {
      return actionFail('ميزة السلاسل تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.')
    }
    return actionFail('تعذّر نشر السلسلة؛ يرجى المحاولة مجدداً.')
  }

  let parentId = root.id
  for (let index = 1; index < parts.length; index += 1) {
    const { data: part, error: partError } = await supabase
      .from('posts')
      .insert({
        author_id: user.id,
        body: parts[index],
        parent_id: parentId,
        thread_root_id: root.id,
        thread_position: index + 1,
      })
      .select('id')
      .single()

    if (partError) {
      // تراجع آمن: حذف الجزء الأول يحذف بقية الأجزاء عبر ON DELETE CASCADE
      await supabase.from('posts').delete().eq('id', root.id).eq('author_id', user.id)
      return actionFail('تعذّر نشر السلسلة كاملة، فلم يُحفظ أي جزء منها.')
    }

    parentId = part.id
  }

  revalidatePath('/', 'layout')
  return actionOk({ postId: root.id, parts: parts.length }, 'تم نشر السلسلة.')
}

/** تعديل نص التدوينة خلال 15 دقيقة، بتحقق كامل على الخادم */
export async function editPostAction(
  postId: string,
  body: string,
): Promise<ActionResult<{ body: string; editedAt: string }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const text = (body ?? '').trim()
  if (!text) return actionFail('لا يمكن أن تصبح التدوينة فارغة.')
  if (text.length > 500) return actionFail('تجاوزت التدوينة الحد المسموح (500 حرف).')

  const moderation = screenText(text)
  if (!moderation.ok) return actionFail(moderation.message ?? 'المحتوى يخالف ميثاق رَواق الأخلاقي.')

  const { data: post, error } = await supabase
    .from('posts')
    .select('author_id, created_at, hidden, repost_of_id')
    .eq('id', postId)
    .maybeSingle()

  if (error) return actionFail('تعذّر التحقق من التدوينة.')
  if (!post) return actionFail('التدوينة لم تعد متاحة.')
  if (post.author_id !== user.id) return actionFail('لا يمكنك تعديل تدوينة غيرك.')
  if (post.repost_of_id) return actionFail('لا يمكن تعديل إعادة النشر.')

  const age = Date.now() - new Date(post.created_at).getTime()
  if (!Number.isFinite(age) || age > EDIT_WINDOW_MS) {
    return actionFail('انتهت مهلة التعديل (15 دقيقة من النشر).')
  }

  const editedAt = new Date().toISOString()
  const { error: updateError } = await supabase
    .from('posts')
    .update({ body: text, edited_at: editedAt })
    .eq('id', postId)
    .eq('author_id', user.id)

  if (updateError) {
    if (updateError.code === '22023') {
      return actionFail('المحتوى يخالف ميثاق رَواق الأخلاقي.')
    }
    if (updateError.code === '42501') {
      return actionFail('ميزة التعديل تحتاج صلاحية عمود edited_at (أعد تطبيق sql/011).')
    }
    if (isMissingSchemaError(updateError)) {
      return actionFail('ميزة التعديل تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.')
    }
    console.error('تعذّر حفظ التعديل:', updateError.code, updateError.message)
    return actionFail('تعذّر حفظ التعديل.')
  }

  revalidatePath('/', 'layout')
  return actionOk({ body: text, editedAt }, 'تم حفظ التعديل.')
}

/** تثبيت تدوينة في أعلى الملف الشخصي أو إلغاء تثبيتها */
export async function togglePinPostAction(
  postId: string,
): Promise<ActionResult<{ pinned: boolean }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data: post } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return actionFail('التدوينة لم تعد متاحة.')
  if (post.author_id !== user.id) return actionFail('لا يمكنك تثبيت تدوينة غيرك.')

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('pinned_post_id')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    if (isMissingSchemaError(profileError)) {
      return actionFail('ميزة التثبيت تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.')
    }
    return actionFail('تعذّر قراءة حالة التثبيت.')
  }

  const currentlyPinned = profile?.pinned_post_id === postId
  const next = currentlyPinned ? null : postId

  const { error } = await supabase
    .from('profiles')
    .update({ pinned_post_id: next })
    .eq('id', user.id)

  if (error) {
    if (error.code === '42501') {
      return actionFail('ميزة التثبيت تحتاج صلاحية عمود pinned_post_id (أعد تطبيق sql/011).')
    }
    console.error('تعذّر تحديث التثبيت:', error.code, error.message)
    return actionFail('تعذّر تحديث التثبيت.')
  }

  revalidatePath('/', 'layout')
  return actionOk(
    { pinned: next === postId },
    next === postId ? 'تم تثبيت التدوينة.' : 'تم إلغاء التثبيت.',
  )
}

/** تصويت ذرّي على استطلاع، وإعادة الخيارات بالنسب المحدثة */
export async function castPollVoteAction(
  pollId: string,
  optionId: string,
): Promise<ActionResult<{ total_votes: number; options: PollOptionView[]; my_option_id: string }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول للتصويت.')

  const { data, error } = await supabase.rpc('cast_poll_vote', {
    p_poll_id: pollId,
    p_option_id: optionId,
  })

  if (error) {
    if (isMissingSchemaError(error)) {
      return actionFail('ميزة الاستطلاعات تحتاج تطبيق sql/011_engagement_features.sql على القاعدة.')
    }
    if (error.message.includes('صوّتت')) return actionFail('لقد صوّتت في هذا الاستطلاع من قبل.')
    if (error.message.includes('انتهى')) return actionFail('انتهى وقت التصويت على هذا الاستطلاع.')
    return actionFail('تعذّر تسجيل التصويت.')
  }

  const rows = (data ?? []) as { id: string; label: string; position: number; votes_count: number; percent: number }[]
  const options: PollOptionView[] = rows.map((row) => ({
    id: row.id,
    label: row.label,
    position: Number(row.position),
    votes_count: Number(row.votes_count),
    percent: Number(row.percent),
  }))
  const total = options.reduce((sum, option) => sum + option.votes_count, 0)

  revalidatePath('/', 'layout')
  return actionOk({ total_votes: total, options, my_option_id: optionId }, 'تم تسجيل تصويتك.')
}

/** إغلاق/فتح التعليقات على تدوينة يملكها المستخدم */
export async function setPostCommentsDisabledAction(
  postId: string,
  disabled: boolean,
): Promise<ActionResult<{ disabled: boolean }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data: post } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return actionFail('التدوينة لم تعد متاحة.')
  if (post.author_id !== user.id) return actionFail('لا يمكنك تعديل تدوينة غيرك.')

  const { error } = await supabase
    .from('posts')
    .update({ comments_disabled: disabled })
    .eq('id', postId)
    .eq('author_id', user.id)

  if (error) {
    if (isMissingSchemaError(error)) {
      return actionFail('ميزة إغلاق التعليقات تحتاج تطبيق sql/014_phase4_features.sql على القاعدة.')
    }
    if (error.code === '42501') {
      return actionFail('ميزة إغلاق التعليقات تحتاج صلاحية عمود comments_disabled (أعد تطبيق sql/014).')
    }
    return actionFail('تعذّر تحديث إعدادات التعليقات.')
  }

  revalidatePath('/', 'layout')
  return actionOk(
    { disabled },
    disabled ? 'تم إغلاق التعليقات على هذه التدوينة.' : 'تم فتح التعليقات على هذه التدوينة.',
  )
}

/** حذف تدوينة يملكها المستخدم */
export async function deletePostAction(postId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data: post } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', postId)
    .maybeSingle()

  if (!post) return actionFail('التدوينة لم تعد متاحة.')
  if (post.author_id !== user.id) return actionFail('لا يمكنك حذف تدوينة غيرك.')

  const { error } = await supabase.from('posts').delete().eq('id', postId).eq('author_id', user.id)

  if (error) return actionFail('تعذّر حذف التدوينة.')

  revalidatePath('/', 'layout')
  return actionOk(null, 'تم حذف التدوينة.')
}

/** إعادة النشر: تبديل الحالة */
export async function toggleRepostAction(
  postId: string,
): Promise<ActionResult<{ reposted: boolean; repostCount: number }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { data: original } = await supabase
    .from('posts')
    .select('id, repost_count, hidden')
    .eq('id', postId)
    .maybeSingle()

  if (!original) return actionFail('التدوينة لم تعد متاحة.')
  if (original.hidden) return actionFail('لا يمكن إعادة نشر تدوينة مخفية.')

  const { data: existing } = await supabase
    .from('posts')
    .select('id')
    .eq('author_id', user.id)
    .eq('repost_of_id', postId)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase.from('posts').delete().eq('id', existing.id)
    if (error) return actionFail('تعذّر إلغاء إعادة النشر.')
    revalidatePath('/', 'layout')
    const { data: fresh } = await supabase
      .from('posts')
      .select('repost_count')
      .eq('id', postId)
      .maybeSingle()
    return actionOk({
      reposted: false,
      repostCount: fresh?.repost_count ?? Math.max(0, original.repost_count - 1),
    })
  }

  const { error } = await supabase.from('posts').insert({
    author_id: user.id,
    body: '',
    repost_of_id: postId,
  })

  if (error) {
    if (error.code === '23505') {
      return actionOk({ reposted: true, repostCount: original.repost_count })
    }
    return actionFail('تعذّرت إعادة النشر.')
  }

  revalidatePath('/', 'layout')
  const { data: fresh } = await supabase
    .from('posts')
    .select('repost_count')
    .eq('id', postId)
    .maybeSingle()

  return actionOk({ reposted: true, repostCount: fresh?.repost_count ?? original.repost_count + 1 })
}
