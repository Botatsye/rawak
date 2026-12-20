import type { SupabaseClient } from '@supabase/supabase-js'

import { createClient } from '@/lib/supabase/server'
import type { Database, Post, PostWithAuthor, Profile } from '@/lib/database.types'
import { attachEngagementColumns, enrichPosts, isMissingSchemaError } from '@/lib/data/engagement'

type DbClient = SupabaseClient<Database>

export const POST_FIELDS =
  'id, author_id, parent_id, repost_of_id, body, media_paths, hashtags, has_media, hidden, hidden_at, hidden_reason, like_count, reply_count, repost_count, created_at, comments_disabled'

export const PROFILE_FIELDS =
  'id, username, full_name, bio, avatar_path, cover_path, dm_privacy, is_verified, gender, username_changed_at, follower_count, following_count, post_count, created_at, updated_at'

/** حقول الملف مع عمود التثبيت (تُقرأ بتراجع آمن قبل تطبيق sql/011) */
export const PROFILE_FIELDS_FULL = `${PROFILE_FIELDS}, pinned_post_id`

/** ملف شخصي كامل، أو null إذا لم يوجد */
export async function selectProfileFull(
  supabase: Awaited<ReturnType<typeof createClient>>,
  column: 'id' | 'username',
  value: string,
): Promise<Profile | null> {
  const query = (fields: string) =>
    supabase.from('profiles').select(fields).eq(column, value).maybeSingle()

  const full = await query(PROFILE_FIELDS_FULL)
  if (!full.error && full.data) {
    const row = full.data as unknown as Profile
    return { ...row, pinned_post_id: row.pinned_post_id ?? null }
  }

  if (full.error && !isMissingSchemaError(full.error)) {
    console.error('تعذّر تحميل الملف الشخصي:', full.error.message)
    return null
  }

  const base = await query(PROFILE_FIELDS)
  if (base.error || !base.data) return null
  return { ...(base.data as unknown as Profile), pinned_post_id: null }
}

/** يضمن وجود المصفوفة */
function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items))
}

/**
 * ضمّ بيانات أصحاب التدوينات في استعلام واحد لكل دفعة (تفادياً لـ N+1).
 */
export async function attachAuthors(posts: Post[], providedClient?: DbClient): Promise<PostWithAuthor[]> {
  if (posts.length === 0) return []

  const supabase = providedClient ?? (await createClient())
  const rows = await attachEngagementColumns(supabase, posts)
  const authorIds = unique(rows.map((post) => post.author_id))

  const { data: profiles } = await supabase
    .from('profiles')
    .select(PROFILE_FIELDS)
    .in('id', authorIds)

  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]))

  return rows.map((post) => {
    const author = profileMap.get(post.author_id)
    return {
      ...post,
      author: {
        id: author?.id ?? post.author_id,
        username: author?.username ?? 'مستخدم',
        full_name: author?.full_name ?? 'مستخدم رَواق',
        avatar_path: author?.avatar_path ?? null,
        is_verified: author?.is_verified ?? false,
        dm_privacy: author?.dm_privacy ?? 'following_only',
        gender: author?.gender ?? null,
      },
    } as PostWithAuthor
  })
}

/**
 * حالة المُتفاعِل: التدوينات التي أعجب بها أو حفظها أو أعاد نشرها.
 */
export async function attachViewerState(posts: PostWithAuthor[]): Promise<PostWithAuthor[]> {
  if (posts.length === 0) return []

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return enrichPosts(supabase, posts, null)

  const postIds = posts.map((post) => post.id)

  const authorIds = unique(posts.map((post) => post.author_id))
  const [likes, bookmarks, reposts, blocks, mutes] = await Promise.all([
    supabase.from('likes').select('post_id').eq('user_id', user.id).in('post_id', postIds),
    supabase.from('bookmarks').select('post_id').eq('user_id', user.id).in('post_id', postIds),
    supabase.from('posts').select('id, repost_of_id').eq('author_id', user.id).in('repost_of_id', postIds),
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', user.id).in('blocked_id', authorIds),
    supabase.from('user_mutes').select('muted_id').eq('muter_id', user.id).in('muted_id', authorIds),
  ])

  const liked = new Set((likes.data ?? []).map((row) => row.post_id))
  const bookmarked = new Set((bookmarks.data ?? []).map((row) => row.post_id))
  const reposted = new Set((reposts.data ?? []).map((row) => row.repost_of_id).filter(Boolean) as string[])
  const blocked = new Set((blocks.data ?? []).map((row) => row.blocked_id))
  const muted = new Set((mutes.data ?? []).map((row) => row.muted_id))

  return enrichPosts(
    supabase,
    posts.map((post) => ({
      ...post,
      liked_by_me: liked.has(post.id),
      bookmarked_by_me: bookmarked.has(post.id),
      reposted_by_me: reposted.has(post.id),
      blocked_by_me: blocked.has(post.author_id),
      muted_by_me: muted.has(post.author_id),
    })),
    user.id,
  )
}

/**
 * توحيد إعادة النشر: نعرض التدوينة الأصلية مع سطر «أعاد النشر …».
 */
export async function hydrateReposts(posts: Post[], providedClient?: DbClient): Promise<PostWithAuthor[]> {
  const repostRows = posts.filter((post) => post.repost_of_id !== null)
  if (repostRows.length === 0) return attachAuthors(posts, providedClient)

  const originalIds = unique(repostRows.map((post) => post.repost_of_id as string))
  const reposterIds = unique(repostRows.map((post) => post.author_id))

  const supabase = providedClient ?? (await createClient())
  const [originalsResult, reposterProfilesResult] = await Promise.all([
    supabase.from('posts').select(POST_FIELDS).in('id', originalIds),
    supabase.from('profiles').select(PROFILE_FIELDS).in('id', reposterIds),
  ])

  const originalMap = new Map((originalsResult.data ?? []).map((post) => [post.id, post]))
  const reposterMap = new Map((reposterProfilesResult.data ?? []).map((profile) => [profile.id, profile]))

  // كل مُعيدي النشر لكل تدوينة أصلية (قد يعيد عدة مستخدمين نشر التدوينة نفسها)
  const repostRowsByOriginal = new Map<string, Post[]>()
  for (const row of repostRows) {
    const key = row.repost_of_id as string
    const list = repostRowsByOriginal.get(key)
    if (list) list.push(row)
    else repostRowsByOriginal.set(key, [row])
  }

  // نعرض التدوينة الأصلية مرّة واحدة فقط: إن أُعيد نشرها ظهرت بنسخة «أعاد النشر»
  const displayed: (Post & { repost_row_id?: string | null })[] = []
  const seenOriginals = new Set<string>()

  for (const post of posts) {
    if (!post.repost_of_id) {
      if (repostRowsByOriginal.has(post.id)) continue
      displayed.push(post)
      continue
    }

    const original = originalMap.get(post.repost_of_id) as Post | undefined
    if (!original) {
      displayed.push(post)
      continue
    }

    if (seenOriginals.has(original.id)) continue
    seenOriginals.add(original.id)
    displayed.push({ ...original, repost_row_id: post.id })
  }

  const withAuthors = await attachAuthors(displayed as Post[], supabase)

  return withAuthors.map((post) => {
    const rows = post.repost_row_id ? repostRowsByOriginal.get(post.id) : undefined
    if (!rows || rows.length === 0) return post

    const reposters = rows.map((row) => {
      const profile = reposterMap.get(row.author_id)
      return {
        id: row.author_id,
        username: profile?.username ?? 'مستخدم',
        full_name: profile?.full_name ?? 'مستخدم رَواق',
      }
    })

    return {
      ...post,
      repost_row_id: rows[0]?.id ?? null,
      reposter: reposters[0] ?? null,
      reposters,
    } as PostWithAuthor
  })
}

/** يزيل التدوينات المخفية والمُحذوفة من مصفوفة */
export function visiblePosts(posts: Post[]): Post[] {
  return posts.filter((post) => !post.hidden)
}

export type { Profile }
