import type { SupabaseClient } from '@supabase/supabase-js'

import type {
  Database,
  PollOptionView,
  PollView,
  Post,
  PostWithAuthor,
  QuotedPostView,
} from '@/lib/database.types'

/**
 * توسعة التفاعل تعيش في sql/011. قبل تطبيقه على القاعدة الحية
 * تفشل أعمدة/جداول هذه الطبقة، فنُطفئها مرة واحدة ونُكمل بالبيانات الأساسية.
 */
type Client = SupabaseClient<Database>

let engagementAvailable: boolean | null = null
let pollsAvailable: boolean | null = null

export function engagementEnabled(): boolean {
  return engagementAvailable !== false
}

export function pollsEnabled(): boolean {
  return pollsAvailable !== false
}

/** هل الخطأ بسبب ترحيل غير مطبّق بعد؟ */
export function isMissingSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const code = error.code ?? ''
  if (['42703', '42P01', 'PGRST204', 'PGRST205', 'PGRST202'].includes(code)) return true
  return /quoted_post_id|thread_root_id|thread_position|edited_at|pinned_post_id|polls|poll_options|poll_votes|cast_poll_vote/i.test(
    error.message ?? '',
  )
}

const ENGAGEMENT_SELECT = 'id, quoted_post_id, thread_root_id, thread_position, edited_at'
const QUOTED_SELECT = 'id, author_id, body, media_paths, created_at, hidden'
const POLL_SELECT = 'id, post_id, expires_at'

function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items))
}

/** يضمن وجود قيم افتراضية للأعمدة الجديدة حتى قبل تطبيق الترحيل */
export function normalizePost<T extends Post>(post: T): T {
  return {
    ...post,
    quoted_post_id: post.quoted_post_id ?? null,
    thread_root_id: post.thread_root_id ?? null,
    thread_position: post.thread_position ?? null,
    edited_at: post.edited_at ?? null,
    comments_disabled: post.comments_disabled ?? false,
    media_paths: post.media_paths ?? [],
    hashtags: post.hashtags ?? [],
  }
}

/** يقرأ أعمدة التفاعل في استعلام دفعي واحد (تفادياً لـ N+1) */
export async function attachEngagementColumns<T extends Post>(
  supabase: Client,
  posts: T[],
): Promise<T[]> {
  const normalized = posts.map((post) => normalizePost(post))
  if (normalized.length === 0 || engagementAvailable === false) return normalized

  const ids = unique(normalized.map((post) => post.id))
  const { data, error } = await supabase.from('posts').select(ENGAGEMENT_SELECT).in('id', ids)

  if (error) {
    if (isMissingSchemaError(error)) engagementAvailable = false
    else console.error('تعذّر تحميل أعمدة التفاعل:', error.message)
    return normalized
  }

  engagementAvailable = true
  const map = new Map((data ?? []).map((row) => [row.id, row]))

  return normalized.map((post) => normalizePost({ ...post, ...(map.get(post.id) ?? {}) }))
}

/** يجلب الشبكة المقتبَسة لكل التدوينات دفعة واحدة */
export async function attachQuotedViews(
  supabase: Client,
  posts: PostWithAuthor[],
): Promise<PostWithAuthor[]> {
  if (posts.length === 0 || engagementAvailable === false) return posts

  const quotedIds = unique(
    posts.map((post) => post.quoted_post_id).filter((id): id is string => Boolean(id)),
  )
  if (quotedIds.length === 0) return posts

  const { data: rows, error } = await supabase.from('posts').select(QUOTED_SELECT).in('id', quotedIds)
  if (error) {
    if (isMissingSchemaError(error)) engagementAvailable = false
    else console.error('تعذّر تحميل التدوينات المقتبَسة:', error.message)
    return posts
  }

  const visible = (rows ?? []).filter((row) => !row.hidden)
  const authorIds = unique(visible.map((row) => row.author_id))

  const profiles =
    authorIds.length > 0
      ? (
          await supabase
            .from('profiles')
            .select('id, username, full_name, avatar_path, is_verified')
            .in('id', authorIds)
        ).data ?? []
      : []

  const profileMap = new Map(profiles.map((profile) => [profile.id, profile]))
  const quotedMap = new Map<string, QuotedPostView>()

  for (const row of visible) {
    const author = profileMap.get(row.author_id)
    quotedMap.set(row.id, {
      id: row.id,
      body: row.body,
      media_paths: row.media_paths ?? [],
      created_at: row.created_at,
      author: {
        username: author?.username ?? 'مستخدم',
        full_name: author?.full_name ?? 'مستخدم رَواق',
        avatar_path: author?.avatar_path ?? null,
        is_verified: author?.is_verified ?? false,
      },
    })
  }

  return posts.map((post) => {
    if (!post.quoted_post_id) return post
    const quoted = quotedMap.get(post.quoted_post_id) ?? null
    return { ...post, quoted, quoted_missing: quoted === null }
  })
}

/** يجلب الاستطلاعات وخياراتها وتصويت المشاهد لكل التدوينات دفعة واحدة */
export async function attachPollViews(
  supabase: Client,
  posts: PostWithAuthor[],
  viewerId: string | null,
): Promise<PostWithAuthor[]> {
  if (posts.length === 0 || pollsAvailable === false) return posts

  const postIds = unique(posts.map((post) => post.id))
  const { data: pollless, error } = await supabase.from('polls').select(POLL_SELECT).in('post_id', postIds)

  if (error) {
    if (isMissingSchemaError(error)) pollsAvailable = false
    else console.error('تعذّر تحميل الاستطلاعات:', error.message)
    return posts
  }

  const pollRows = pollless ?? []
  if (pollRows.length === 0) return posts
  pollsAvailable = true

  const pollIds = pollRows.map((row) => row.id)

  const [optionsResult, votesResult] = await Promise.all([
    supabase
      .from('poll_options')
      .select('id, poll_id, label, position, votes_count')
      .in('poll_id', pollIds)
      .order('position', { ascending: true }),
    viewerId
      ? supabase
          .from('poll_votes')
          .select('poll_id, option_id')
          .eq('user_id', viewerId)
          .in('poll_id', pollIds)
      : Promise.resolve({ data: [] as { poll_id: string; option_id: string }[], error: null }),
  ])

  if (optionsResult.error) {
    console.error('تعذّر تحميل خيارات الاستطلاعات:', optionsResult.error.message)
    return posts
  }

  const optionsByPoll = new Map<string, PollOptionView[]>()
  for (const option of optionsResult.data ?? []) {
    const list = optionsByPoll.get(option.poll_id) ?? []
    list.push({
      id: option.id,
      label: option.label,
      position: option.position,
      votes_count: option.votes_count,
      percent: 0,
    })
    optionsByPoll.set(option.poll_id, list)
  }

  const myVotes = new Map<string, string>()
  for (const vote of (votesResult.data ?? []) as { poll_id: string; option_id: string }[]) {
    myVotes.set(vote.poll_id, vote.option_id)
  }

  const pollMap = new Map<string, PollView>()
  for (const row of pollRows) {
    const options = optionsByPoll.get(row.id) ?? []
    const total = options.reduce((sum, option) => sum + option.votes_count, 0)
    const withPercent = options.map((option) => ({
      ...option,
      percent: total > 0 ? Math.round((option.votes_count * 1000) / total) / 10 : 0,
    }))
    pollMap.set(row.post_id, {
      id: row.id,
      post_id: row.post_id,
      expires_at: row.expires_at,
      total_votes: total,
      options: withPercent,
      my_option_id: myVotes.get(row.id) ?? null,
    })
  }

  return posts.map((post) => ({ ...post, poll: pollMap.get(post.id) ?? null }))
}

/** يعدّ أجزاء السلسلة عند الجزء الأول، في استعلام واحد */
export async function attachThreadCounts(
  supabase: Client,
  posts: PostWithAuthor[],
): Promise<PostWithAuthor[]> {
  if (posts.length === 0 || engagementAvailable === false) return posts

  const rootIds = posts
    .filter((post) => post.thread_position === 1)
    .map((post) => post.id)
  if (rootIds.length === 0) return posts

  const { data, error } = await supabase
    .from('posts')
    .select('thread_root_id')
    .in('thread_root_id', rootIds)

  if (error) {
    if (isMissingSchemaError(error)) engagementAvailable = false
    else console.error('تعذّر تحميل أجزاء السلاسل:', error.message)
    return posts
  }

  const counts = new Map<string, number>()
  for (const row of data ?? []) {
    if (!row.thread_root_id) continue
    counts.set(row.thread_root_id, (counts.get(row.thread_root_id) ?? 0) + 1)
  }

  return posts.map((post) =>
    post.thread_position === 1
      ? { ...post, thread_count: (counts.get(post.id) ?? 0) + 1 }
      : post,
  )
}

/** يطبّق كل توسعات العرض على دفعة تدوينات */
export async function enrichPosts(
  supabase: Client,
  posts: PostWithAuthor[],
  viewerId: string | null,
): Promise<PostWithAuthor[]> {
  if (posts.length === 0) return posts
  const [withQuoted, withPolls, withThreads] = await Promise.all([
    attachQuotedViews(supabase, posts),
    attachPollViews(supabase, posts, viewerId),
    attachThreadCounts(supabase, posts),
  ])
  // الدوال الثلاث تعيد المصفوفة نفسها بالترتيب، فالدمج بالفهرس
  return withPolls.map((post, index) => ({
    ...post,
    quoted: withQuoted[index]?.quoted ?? post.quoted ?? null,
    quoted_missing: withQuoted[index]?.quoted_missing ?? post.quoted_missing,
    thread_count: withThreads[index]?.thread_count ?? post.thread_count,
  }))
}
