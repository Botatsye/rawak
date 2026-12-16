import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/database.types'
import { queuePushToUser } from '@/lib/push/server'

export type NotifyKind = 'message' | 'reply' | 'mention' | 'like' | 'follow'

export interface NotifyActor {
  username: string
  full_name: string
}

interface NotifyInput {
  userId: string | null | undefined
  actorId: string
  kind: NotifyKind
  url?: string
  snippet?: string
  tag?: string
  /** بيانات الفاعل إن كانت محمّلة مسبقاً (تفادياً لاستعلام مكرر) */
  actor?: NotifyActor | null
}

/** يجهّز نص الإشعار ويرسله بعد إتمام الرد عبر queuePushToUser. */
export async function notifyPush(
  supabase: SupabaseClient<Database>,
  input: NotifyInput,
): Promise<void> {
  const { userId, actorId, kind } = input
  if (!userId || !actorId || userId === actorId) return

  try {
    let actor = input.actor ?? null
    if (!actor) {
      const { data } = await supabase
        .from('profiles')
        .select('username, full_name')
        .eq('id', actorId)
        .maybeSingle()
      actor = data ?? null
    }

    const name = actor?.full_name?.trim() || (actor?.username ? `@${actor.username}` : 'مستخدم رَواق')
    const snippet = (input.snippet ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
    const url = input.url || (actor?.username ? `/profile/${actor.username}` : '/')

    let title = ''
    let body = ''
    let event: 'message' | 'reply' | 'mention' | 'like' | 'follow'

    switch (kind) {
      case 'message':
        event = 'message'
        title = `${name} أرسل لك رسالة جديدة`
        body = snippet || 'افتح المحادثة لقراءة الرسالة.'
        break
      case 'reply':
        event = 'reply'
        title = `${name} ردّ عليك`
        body = snippet || 'افتح التدوينة لقراءة الرد.'
        break
      case 'mention':
        event = 'mention'
        title = `${name} أشار إليك`
        body = snippet || 'افتح التدوينة لقراءة الإشارة.'
        break
      case 'like':
        event = 'like'
        title = `${name} أعجب بتدوينتك`
        body = snippet || 'افتح التدوينة لمشاهدة التفاعل.'
        break
      default:
        event = 'follow'
        title = `${name} يتابعك الآن`
        body = 'زر ملفه الشخصي وتعرّف على تدويناته.'
        break
    }

    queuePushToUser({
      userId,
      actorId,
      event,
      title,
      body,
      url,
      tag: input.tag,
    })
  } catch (error) {
    console.error('تعذّر تجهيز إشعار الدفع:', error)
  }
}

/** يستخرج أسماء المستخدمين المشار إليها بـ@ من نص التدوينة (بلا تكرار). */
export function extractMentionedUsernames(body: string, limit = 10): string[] {
  const names = new Set<string>()
  const pattern = /@([A-Za-z0-9_]{2,30})/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(body)) !== null) {
    names.add(match[1].toLowerCase())
    if (names.size >= limit) break
  }
  return Array.from(names)
}
