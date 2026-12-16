import type { Post, PostWithAuthor, Profile } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import {
  attachAuthors,
  attachViewerState,
  hydrateReposts,
  POST_FIELDS,
  PROFILE_FIELDS,
} from '@/lib/data/shared'
import { sanitizeFilterValue } from '@/lib/utils'

export interface FeedCursor {
  score?: number | null
  createdAt?: string | null
  id?: string | null
}

export interface FeedResult {
  posts: PostWithAuthor[]
  nextCursor: FeedCursor | null
}

/** خلاصة «لك»: مرجّحة بالتفاعل مع اضمحلال زمني */
export async function fetchForYouFeed(
  limit = 20,
  cursor: FeedCursor = {},
): Promise<FeedResult> {
  const supabase = await createClient()

  const { data, error } = await supabase.rpc('get_for_you_feed', {
    p_limit: limit,
    p_cursor_score: cursor.score ?? null,
    p_cursor_created: cursor.createdAt ?? null,
    p_cursor_id: cursor.id ?? null,
  })

  if (error) {
    console.error('تعذّر تحميل خلاصة «لك»:', error.message)
    return { posts: [], nextCursor: null }
  }

  const rows = (data ?? []) as (Post & { score?: number })[]
  const posts = await hydrateReposts(rows)
  const withState = await attachViewerState(posts)

  const last = rows[rows.length - 1]
  const nextCursor =
    rows.length === limit && last
      ? { score: last.score ?? null, createdAt: last.created_at, id: last.id }
      : null

  return { posts: withState, nextCursor }
}

/** خلاصة «أتابعهم»: زمنية بحتة */
export async function fetchFollowingFeed(
  limit = 20,
  cursor: FeedCursor = {},
): Promise<FeedResult> {
  const supabase = await createClient()

  const { data, error } = await supabase.rpc('get_following_feed', {
    p_limit: limit,
    p_cursor_created: cursor.createdAt ?? null,
    p_cursor_id: cursor.id ?? null,
  })

  if (error) {
    console.error('تعذّر تحميل خلاصة «أتابعهم»:', error.message)
    return { posts: [], nextCursor: null }
  }

  const rows = (data ?? []) as Post[]
  const posts = await hydrateReposts(rows)
  const withState = await attachViewerState(posts)

  const last = rows[rows.length - 1]
  const nextCursor =
    rows.length === limit && last ? { createdAt: last.created_at, id: last.id } : null

  return { posts: withState, nextCursor }
}

/** الوسوم النشطة خلال آخر سبعة أيام */
export async function fetchTrendingHashtags(limit = 12): Promise<{ tag: string; posts_count: number }[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_trending_hashtags', {
    p_window_days: 7,
    p_limit: limit,
  })

  if (error) {
    console.error('تعذّر تحميل الوسوم النشطة:', error.message)
    return []
  }
  return (data ?? []) as { tag: string; posts_count: number }[]
}

/** حسابات مقترحة */
export async function fetchSuggestedAccounts(limit = 5): Promise<Profile[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_suggested_accounts', { p_limit: limit })

  if (error) {
    console.error('تعذّر تحميل الحسابات المقترحة:', error.message)
    return []
  }
  return (data ?? []) as Profile[]
}

/** تدوينات وسم معيّن */
export async function fetchHashtagPosts(
  tag: string,
  limit = 20,
  cursor: FeedCursor = {},
): Promise<FeedResult> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_hashtag_posts', {
    p_tag: tag.replace(/^#/, '').toLowerCase(),
    p_limit: limit,
    p_cursor_created: cursor.createdAt ?? null,
    p_cursor_id: cursor.id ?? null,
  })

  if (error) {
    console.error('تعذّر تحميل تدوينات الوسم:', error.message)
    return { posts: [], nextCursor: null }
  }

  const rows = (data ?? []) as Post[]
  const posts = await hydrateReposts(rows)
  const withState = await attachViewerState(posts)

  const last = rows[rows.length - 1]
  const nextCursor =
    rows.length === limit && last ? { createdAt: last.created_at, id: last.id } : null

  return { posts: withState, nextCursor }
}

/** بحث في التدوينات */
export async function searchPosts(query: string, limit = 20): Promise<PostWithAuthor[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const clean = sanitizeFilterValue(trimmed)
  if (!clean) return []

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('posts')
    .select(POST_FIELDS)
    .ilike('body', `%${clean}%`)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('تعذّر البحث في التدوينات:', error.message)
    return []
  }

  const posts = await hydrateReposts((data ?? []) as Post[])
  return attachViewerState(posts)
}

/** بحث في الحسابات */
export async function searchProfiles(query: string, limit = 12): Promise<Profile[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const supabase = await createClient()
  const clean = sanitizeFilterValue(trimmed)
  const pattern = `%${clean.toLowerCase()}%`
  const namePattern = `%${clean}%`

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_FIELDS)
    .or(`username.ilike."${pattern}",full_name.ilike."${namePattern}"`)
    .order('follower_count', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('تعذّر البحث في الحسابات:', error.message)
    return []
  }

  const results = (data ?? []) as Profile[]

  // استبعاد الحسابات المحظورة في الاتجاهين
  const blocked = await fetchBlockedProfileIds()
  if (blocked.size === 0) return results

  return results.filter((profile) => !blocked.has(profile.id))
}

/** معرّفات الحسابات المحظورة في الاتجاهين (للمشاهد الحالي) */
export async function fetchBlockedProfileIds(): Promise<Set<string>> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('blocked_profile_ids')

  if (error) {
    console.error('تعذّر جلب الحسابات المحظورة:', error.message)
    return new Set<string>()
  }

  return new Set((data ?? []) as string[])
}

/** حسابات قريبة من استعلام البحث (للمتابعة السريعة) */
export async function fetchProfilesByIds(ids: string[]): Promise<Profile[]> {
  if (ids.length === 0) return []
  const supabase = await createClient()
  const { data } = await supabase.from('profiles').select(PROFILE_FIELDS).in('id', ids)
  return (data ?? []) as Profile[]
}

/** التدوينات التي أعجب بها المستخدم */
export async function fetchLikedPosts(userId: string, limit = 30): Promise<PostWithAuthor[]> {
  const supabase = await createClient()
  const { data: likes } = await supabase
    .from('likes')
    .select('post_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  const postIds = (likes ?? []).map((like) => like.post_id)
  if (postIds.length === 0) return []

  const { data: posts } = await supabase.from('posts').select(POST_FIELDS).in('id', postIds)
  const hydrated = await hydrateReposts((posts ?? []) as Post[])
  const withState = await attachViewerState(hydrated)

  const orderMap = new Map(postIds.map((id, index) => [id, index]))
  return withState.sort(
    (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0),
  )
}

export { attachAuthors }
