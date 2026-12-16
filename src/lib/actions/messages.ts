'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { screenText } from '@/lib/moderation'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from '@/lib/actions/rate-limit'
import { isUuid } from '@/lib/push/validation'
import { notifyPush } from '@/lib/push/notify'

/** فتح محادثة (أو إنشاؤها) بعد التحقق من سياسة الخصوصية */
export async function startConversationAction(
  otherId: string,
): Promise<ActionResult<{ conversationId: string }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')
  if (user.id === otherId) return actionFail('لا يمكنك مراسلة حسابك.')

  const { data: allowed } = await supabase.rpc('can_message', {
    p_sender: user.id,
    p_recipient: otherId,
  })

  if (!allowed) {
    return actionFail('لا يمكن مراسلة هذا الحساب حالياً حسب إعدادات خصوصيته.')
  }

  // 10 محادثات جديدة كل ساعة
  if (!(await consumeRateLimit(supabase, `conversation:${user.id}`, 3600, 10))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { data, error } = await supabase.rpc('open_conversation', { p_other: otherId })

  if (error) {
    return actionFail('تعذّر فتح المحادثة؛ يرجى المحاولة مجدداً.')
  }

  revalidatePath('/messages', 'layout')
  return actionOk({ conversationId: String(data) })
}

/** إرسال رسالة (نص فقط) بعد الفحص الأخلاقي */
/** إرسال رسالة (نص فقط) بعد الفحص الأخلاقي؛ يقبل معرّفاً من العميل لإرسال آمن ومتكرر. */
export async function sendMessageAction(
  conversationId: string,
  body: string,
  clientId?: string,
): Promise<ActionResult<{ messageId: string; createdAt: string }>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const text = body.trim()
  if (!text) return actionFail('لا يمكن إرسال رسالة فارغة.')
  if (text.length > 2000) return actionFail('الرسالة أطول من الحد المسموح (2000 حرف).')

  const moderation = screenText(text)
  if (!moderation.ok) {
    return actionFail(moderation.message ?? 'الرسالة تخالف ميثاق رَواق الأخلاقي.')
  }

  // 30 رسالة كل دقيقة
  if (!(await consumeRateLimit(supabase, `message:${user.id}`, 60, 30))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { data: conversation } = await supabase
    .from('conversations')
    .select('id, user_a, user_b')
    .eq('id', conversationId)
    .maybeSingle()

  if (!conversation) return actionFail('المحادثة لم تعد متاحة.')

  const otherId = conversation.user_a === user.id ? conversation.user_b : conversation.user_a

  const { data: allowed } = await supabase.rpc('can_message', {
    p_sender: user.id,
    p_recipient: otherId,
  })

  if (!allowed) {
    return actionFail('لا يمكن إرسال رسائل إلى هذا الحساب حالياً حسب إعدادات خصوصيته.')
  }

  const messageId = isUuid(clientId) ? clientId : crypto.randomUUID()

  const { data, error } = await supabase
    .from('messages')
    .insert({ id: messageId, conversation_id: conversationId, sender_id: user.id, body: text })
    .select('id, created_at')
    .single()

  if (error) {
    // إعادة محاولة لنفس المعرّف: نعتبرها ناجحة إن كانت الرسالة موجودة بالفعل للمستخدم والمحادثة نفسها
    if (error.code === '23505') {
      const { data: existing } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, created_at')
        .eq('id', messageId)
        .maybeSingle()

      if (
        existing &&
        existing.conversation_id === conversationId &&
        existing.sender_id === user.id
      ) {
        revalidatePath('/messages', 'layout')
        return actionOk({ messageId: existing.id, createdAt: existing.created_at })
      }
      return actionFail('تعذّر إرسال الرسالة؛ أعد المحاولة.')
    }
    if (error.code === '22023') {
      return actionFail('الرسالة تخالف ميثاق رَواق الأخلاقي.')
    }
    if (error.code === '42501') {
      return actionFail('لا تملك صلاحية إرسال رسالة في هذه المحادثة.')
    }
    return actionFail('تعذّر إرسال الرسالة؛ تحقّق من اتصالك ثم أعد المحاولة.')
  }

  await notifyPush(supabase, {
    userId: otherId,
    actorId: user.id,
    kind: 'message',
    url: `/messages?c=${conversationId}`,
    snippet: text,
    tag: `conversation-${conversationId}`,
  })

  revalidatePath('/messages', 'layout')
  return actionOk({ messageId: data.id, createdAt: data.created_at })
}

/** تعليم رسائل محادثة كمقروءة */
export async function markConversationReadAction(conversationId: string): Promise<ActionResult<null>> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  const { error } = await supabase.rpc('mark_conversation_read', {
    p_conversation_id: conversationId,
  })
  if (error) return actionFail('تعذّر تحديث حالة القراءة.')

  revalidatePath('/messages', 'layout')
  return actionOk(null)
}

export interface SearchedUser {
  id: string
  username: string
  full_name: string
  avatar_path: string | null
  dm_privacy: 'following_only' | 'everyone' | 'closed'
  is_verified: boolean
  /** هل يسير المستخدم الرسالة؟ */
  can_message: boolean
  /** هل المتصفّح يتابعه؟ */
  followed_by_me: boolean
}

/** البحث عن مستخدم لبدء محادثة جديدة */
export async function searchUsersAction(query: string): Promise<ActionResult<SearchedUser[]>> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return actionOk([])

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return actionFail('يلزم تسجيل الدخول.')

  // نزيل محارف فلتر PostgREST الخطرة مع إبقاء الشرطة السفلية جزءاً من اسم المستخدم.
  const clean = trimmed
    .replace(/[",()\\%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const pattern = `%${clean.replace(/^@/, '').toLowerCase()}%`
  const namePattern = `%${clean}%`

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, avatar_path, dm_privacy, is_verified')
    .or(`username.ilike."${pattern}",full_name.ilike."${namePattern}"`)
    .limit(20)

  if (error) {
    return actionFail('تعذّر البحث عن مستخدمين.')
  }

  const candidates = (data ?? []) as {
    id: string
    username: string
    full_name: string
    avatar_path: string | null
    dm_privacy: 'following_only' | 'everyone' | 'closed'
    is_verified: boolean
  }[]

  if (candidates.length === 0) return actionOk([])

  // استبعاد الحسابات المحظورة في الاتجاهين
  const { data: blockedIds } = await supabase.rpc('blocked_profile_ids')
  const blocked = new Set((blockedIds ?? []) as string[])
  const visible = candidates.filter((candidate) => !blocked.has(candidate.id))
  if (visible.length === 0) return actionOk([])

  const { data: followRows } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', user.id)
    .in(
      'following_id',
      visible.map((candidate) => candidate.id),
    )

  const followed = new Set((followRows ?? []).map((row) => row.following_id))

  const targets = visible.filter((candidate) => candidate.id !== user.id)
  if (targets.length === 0) return actionOk([])

  // فحص واحد بالدفعة بدل استدعاء لكل مرشّح (تفادياً N+1)
  const { data: allowedRows } = await supabase.rpc('can_message_many', {
    p_others: targets.map((candidate) => candidate.id),
  })

  const allowedMap = new Map(
    ((allowedRows ?? []) as { id: string; allowed: boolean }[]).map((row) => [row.id, row.allowed]),
  )

  const results: SearchedUser[] = targets.map((candidate) => ({
    id: candidate.id,
    username: candidate.username,
    full_name: candidate.full_name,
    avatar_path: candidate.avatar_path,
    dm_privacy: candidate.dm_privacy,
    is_verified: candidate.is_verified,
    can_message: allowedMap.get(candidate.id) ?? false,
    followed_by_me: followed.has(candidate.id),
  }))

  return actionOk(results)
}
