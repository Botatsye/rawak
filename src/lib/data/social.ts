import type { Message, Notification, Post, PostWithAuthor, Profile } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import { attachAuthors, attachViewerState, hydrateReposts, POST_FIELDS, PROFILE_FIELDS } from '@/lib/data/shared'

export type NotificationFilter = 'all' | 'replies_mentions'

export interface NotificationWithActor extends Notification {
  actor: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_path' | 'is_verified'>
  post?: Post | null
}

/** الإشعارات مع بيانات فاعلها */
export async function fetchNotifications(
  filter: NotificationFilter = 'all',
  limit = 40,
): Promise<NotificationWithActor[]> {
  const supabase = await createClient()

  let query = supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (filter === 'replies_mentions') {
    query = query.in('type', ['reply', 'mention'])
  }

  const { data, error } = await query
  if (error) {
    console.error('تعذّر تحميل الإشعارات:', error.message)
    return []
  }

  const notifications = (data ?? []) as Notification[]
  if (notifications.length === 0) return []

  const actorIds = Array.from(new Set(notifications.map((item) => item.actor_id)))
  const postIds = Array.from(
    new Set(notifications.map((item) => item.post_id).filter(Boolean) as string[]),
  )

  const [actorsResult, postsResult] = await Promise.all([
    supabase.from('profiles').select(PROFILE_FIELDS).in('id', actorIds),
    postIds.length > 0
      ? supabase.from('posts').select(POST_FIELDS).in('id', postIds)
      : Promise.resolve({ data: [] as Post[] }),
  ])

  const actorMap = new Map((actorsResult.data ?? []).map((profile) => [profile.id, profile]))
  const postMap = new Map(((postsResult.data ?? []) as Post[]).map((post) => [post.id, post]))

  return notifications.map((item) => {
    const actor = actorMap.get(item.actor_id)
    return {
      ...item,
      actor: {
        id: actor?.id ?? item.actor_id,
        username: actor?.username ?? 'مستخدم',
        full_name: actor?.full_name ?? 'مستخدم رَواق',
        avatar_path: actor?.avatar_path ?? null,
        is_verified: actor?.is_verified ?? false,
      },
      post: item.post_id ? (postMap.get(item.post_id) ?? null) : null,
    }
  })
}

/** عدّاد الإشعارات غير المقروءة */
export async function fetchUnreadNotificationCount(): Promise<number> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('get_unread_notification_count')
  return typeof data === 'number' ? data : 0
}

/** عدّاد الرسائل غير المقروءة */
export async function fetchUnreadDmCount(): Promise<number> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('get_unread_dm_count')
  return typeof data === 'number' ? data : 0
}

export interface ConversationSummary {
  id: string
  other_id: string
  other_username: string
  other_full_name: string
  other_avatar_path: string | null
  other_dm_privacy: 'following_only' | 'everyone' | 'closed'
  other_is_verified: boolean
  last_message: string
  last_message_at: string
  unread_count: number
}

/** قائمة المحادثات */
export async function fetchConversationList(): Promise<ConversationSummary[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_conversation_list')

  if (error) {
    console.error('تعذّر تحميل قائمة المحادثات:', error.message)
    return []
  }

  const rows = (data ?? []) as Omit<ConversationSummary, 'other_is_verified'>[]
  if (rows.length === 0) return []

  // استعلام واحد لبيانات التوثيق بدل استعلام لكل محادثة (تفادياً N+1)
  const otherIds = Array.from(new Set(rows.map((row) => row.other_id)))
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, is_verified')
    .in('id', otherIds)

  const verified = new Map((profiles ?? []).map((profile) => [profile.id, profile.is_verified]))

  return rows.map((row) => ({
    ...row,
    other_is_verified: verified.get(row.other_id) ?? false,
  }))
}

/** رسائل محادثة */
export async function fetchMessages(conversationId: string, limit = 100): Promise<Message[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit)

  if (error) {
    console.error('تعذّر تحميل الرسائل:', error.message)
    return []
  }
  return (data ?? []) as Message[]
}

/** المحفوظات */
export async function fetchBookmarks(): Promise<PostWithAuthor[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const { data: rows } = await supabase
    .from('bookmarks')
    .select('post_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(60)

  const postIds = (rows ?? []).map((row) => row.post_id)
  if (postIds.length === 0) return []

  const { data: posts } = await supabase.from('posts').select(POST_FIELDS).in('id', postIds)
  const visible = ((posts ?? []) as Post[]).filter((post) => !post.hidden)
  const hydrated = await hydrateReposts(visible)
  const withState = await attachViewerState(hydrated)

  const orderMap = new Map(postIds.map((id, index) => [id, index]))
  return withState.sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0))
}

/** الحسابات المحظورة */
export async function fetchBlockedUsers(): Promise<Profile[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const { data: rows } = await supabase
    .from('user_blocks')
    .select('blocked_id')
    .eq('blocker_id', user.id)
    .order('created_at', { ascending: false })

  const ids = (rows ?? []).map((row) => row.blocked_id)
  if (ids.length === 0) return []

  const { data: profiles } = await supabase.from('profiles').select(PROFILE_FIELDS).in('id', ids)
  const map = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
  return ids.map((id) => map.get(id)).filter(Boolean) as Profile[]
}

/** الحسابات المكتومة (خاصة بالكاتم فقط). */
export async function fetchMutedUsers(): Promise<Profile[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data: rows } = await supabase
    .from('user_mutes').select('muted_id').eq('muter_id', user.id).order('created_at', { ascending: false })
  const ids = (rows ?? []).map((row) => row.muted_id)
  if (ids.length === 0) return []
  const { data: profiles } = await supabase.from('profiles').select(PROFILE_FIELDS).in('id', ids)
  const map = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
  return ids.map((id) => map.get(id)).filter(Boolean) as Profile[]
}
