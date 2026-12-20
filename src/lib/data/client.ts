import type { Post, PostWithAuthor, Profile } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/client'
import { attachEngagementColumns, enrichPosts } from '@/lib/data/engagement'

const PROFILE_FIELDS = 'id, username, full_name, avatar_path, is_verified, dm_privacy, gender'
const POST_FIELDS =
  'id, author_id, parent_id, repost_of_id, body, media_paths, hashtags, has_media, hidden, hidden_at, hidden_reason, like_count, reply_count, repost_count, created_at, comments_disabled'

function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items))
}

/**
 * تجهيز التدوينات في المتصفح (بعد تحميل صفحة جديدة):
 * ضمّ أصحاب التدوينات (بما فيهم أصحاب التدوينات الأصلية المعاد نشرها)،
 * توحيد إعادة النشر، وجلب حالة التفاعل والحظر والكتم للمشاهد.
 */
export async function hydrateClientPosts(
  rows: Post[],
  viewerId: string | null,
): Promise<PostWithAuthor[]> {
  if (rows.length === 0) return []

  const supabase = createClient()

  const repostRows = rows.filter((row) => row.repost_of_id !== null)
  const originalIds = unique(repostRows.map((row) => row.repost_of_id as string))
  const reposterIds = unique(repostRows.map((row) => row.author_id))

  const [originalsResult, reposterResult] = await Promise.all([
    originalIds.length > 0
      ? supabase.from('posts').select(POST_FIELDS).in('id', originalIds)
      : Promise.resolve({ data: [] as Post[] }),
    reposterIds.length > 0
      ? supabase.from('profiles').select(PROFILE_FIELDS).in('id', reposterIds)
      : Promise.resolve({ data: [] as Profile[] }),
  ])

  const originalMap = new Map(((originalsResult.data ?? []) as Post[]).map((post) => [post.id, post]))
  const reposterMap = new Map(
    ((reposterResult.data ?? []) as Profile[]).map((profile) => [profile.id, profile]),
  )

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

  for (const row of rows) {
    if (!row.repost_of_id) {
      if (repostRowsByOriginal.has(row.id)) continue
      displayed.push(row)
      continue
    }

    const original = originalMap.get(row.repost_of_id)
    if (!original) {
      displayed.push(row)
      continue
    }

    if (seenOriginals.has(original.id)) continue
    seenOriginals.add(original.id)
    displayed.push({ ...original, repost_row_id: row.id })
  }

  const rowsWithEngagement = await attachEngagementColumns(supabase, displayed)
  const postIds = rowsWithEngagement.map((row) => row.id)

  // أصحاب التدوينات المعروضة (الأصلية بعد توحيد إعادة النشر، وليس المُعيد فقط)
  const authorIds = unique(rowsWithEngagement.map((row) => row.author_id))
  const profilesResult =
    authorIds.length > 0
      ? await supabase.from('profiles').select(PROFILE_FIELDS).in('id', authorIds)
      : { data: [] as Profile[] }
  const profileMap = new Map(
    ((profilesResult.data ?? []) as Profile[]).map((profile) => [profile.id, profile]),
  )

  const [likesResult, bookmarksResult, repostsResult, blocksResult, mutesResult] =
    await Promise.all([
      viewerId
        ? supabase.from('likes').select('post_id').eq('user_id', viewerId).in('post_id', postIds)
        : Promise.resolve({ data: [] as { post_id: string }[] }),
      viewerId
        ? supabase
            .from('bookmarks')
            .select('post_id')
            .eq('user_id', viewerId)
            .in('post_id', postIds)
        : Promise.resolve({ data: [] as { post_id: string }[] }),
      viewerId
        ? supabase
            .from('posts')
            .select('repost_of_id')
            .eq('author_id', viewerId)
            .in('repost_of_id', postIds)
        : Promise.resolve({ data: [] as { repost_of_id: string | null }[] }),
      viewerId
        ? supabase
            .from('user_blocks')
            .select('blocked_id')
            .eq('blocker_id', viewerId)
            .in('blocked_id', authorIds)
        : Promise.resolve({ data: [] as { blocked_id: string }[] }),
      viewerId
        ? supabase
            .from('user_mutes')
            .select('muted_id')
            .eq('muter_id', viewerId)
            .in('muted_id', authorIds)
        : Promise.resolve({ data: [] as { muted_id: string }[] }),
    ])

  const liked = new Set((likesResult.data ?? []).map((row) => row.post_id))
  const bookmarked = new Set((bookmarksResult.data ?? []).map((row) => row.post_id))
  const reposted = new Set(
    (repostsResult.data ?? [])
      .map((row) => row.repost_of_id)
      .filter((value): value is string => Boolean(value)),
  )
  const blocked = new Set((blocksResult.data ?? []).map((row) => row.blocked_id))
  const muted = new Set((mutesResult.data ?? []).map((row) => row.muted_id))

  const hydrated = rowsWithEngagement.map((row) => {
    const profile = profileMap.get(row.author_id)
    const repostRowsForOriginal = row.repost_row_id ? repostRowsByOriginal.get(row.id) : undefined

    const reposters = (repostRowsForOriginal ?? []).map((repostRow) => {
      const reposterProfile = reposterMap.get(repostRow.author_id)
      return {
        id: repostRow.author_id,
        username: reposterProfile?.username ?? 'مستخدم',
        full_name: reposterProfile?.full_name ?? 'مستخدم رَواق',
      }
    })

    return {
      ...row,
      author: {
        id: profile?.id ?? row.author_id,
        username: profile?.username ?? 'مستخدم',
        full_name: profile?.full_name ?? 'مستخدم رَواق',
        avatar_path: profile?.avatar_path ?? null,
        is_verified: profile?.is_verified ?? false,
        dm_privacy: profile?.dm_privacy ?? 'following_only',
        gender: profile?.gender ?? null,
      },
      repost_row_id: repostRowsForOriginal?.[0]?.id ?? null,
      reposter: reposters[0] ?? null,
      reposters,
      liked_by_me: liked.has(row.id),
      bookmarked_by_me: bookmarked.has(row.id),
      reposted_by_me: reposted.has(row.id),
      blocked_by_me: blocked.has(row.author_id),
      muted_by_me: muted.has(row.author_id),
    } as PostWithAuthor
  })

  return enrichPosts(supabase, hydrated, viewerId)
}
