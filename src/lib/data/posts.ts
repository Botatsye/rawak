import type { Post, PostWithAuthor, Profile } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import {
  attachAuthors,
  attachViewerState,
  hydrateReposts,
  POST_FIELDS,
  PROFILE_FIELDS,
  selectProfileFull,
} from '@/lib/data/shared'
import { isMissingSchemaError } from '@/lib/data/engagement'
import { fetchLikedPosts } from '@/lib/data/feed'

/** تدوينة واحدة مع بيانات صاحبها */
export async function fetchPostById(id: string): Promise<PostWithAuthor | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('posts').select(POST_FIELDS).eq('id', id).maybeSingle()

  if (error || !data) return null

  const [hydrated] = await hydrateReposts([data as Post])
  const [withState] = await attachViewerState([hydrated])
  return withState
}

/**
 * سلسلة الأسلاف: التدوينات الأصلية التي يرد عليها هذا المحتوى،
 * مرتّبة من الأقرب إلى الأبعد، مع بيان وجود أسلاف غير مرئية.
 */
export async function fetchAncestors(post: Post): Promise<{
  posts: PostWithAuthor[]
  hasMissing: boolean
}> {
  const chain: Post[] = []
  let current = post.parent_id
  let hasMissing = false
  const supabase = await createClient()

  while (current && chain.length < 5) {
    const { data } = await supabase.from('posts').select(POST_FIELDS).eq('id', current).maybeSingle()
    if (!data) {
      hasMissing = true
      break
    }
    chain.push(data as Post)
    current = (data as Post).parent_id
  }

  if (chain.length === 0) {
    return { posts: [], hasMissing: post.parent_id !== null }
  }

  const withAuthors = await attachAuthors(chain)
  return { posts: withAuthors.reverse(), hasMissing }
}

/** الردود على تدوينة */
export async function fetchReplies(postId: string): Promise<PostWithAuthor[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('posts')
    .select(POST_FIELDS)
    .eq('parent_id', postId)
    .order('created_at', { ascending: true })
    .limit(100)

  if (error) {
    console.error('تعذّر تحميل الردود:', error.message)
    return []
  }

  const posts = await attachAuthors((data ?? []) as Post[])
  const replies = await attachViewerState(posts)
  // أجزاء السلسلة تُعرض في مسارها المترابط، لا بين ردود الآخرين
  return replies.filter((reply) => reply.thread_root_id !== postId)
}

/** أجزاء السلسلة المرتبطة بجزء أول، مرتّبة بترتيب النشر */
export async function fetchThreadParts(rootId: string): Promise<PostWithAuthor[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('posts')
    .select(POST_FIELDS)
    .eq('thread_root_id', rootId)
    .order('thread_position', { ascending: true })
    .limit(6)

  if (error) {
    if (!isMissingSchemaError(error)) console.error('تعذّر تحميل أجزاء السلسلة:', error.message)
    return []
  }

  const posts = await attachAuthors((data ?? []) as Post[])
  return attachViewerState(posts)
}

/** التدوينات التي تتضمّن وسائط */
export async function fetchMediaPosts(profileId: string, limit = 24): Promise<PostWithAuthor[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('posts')
    .select(POST_FIELDS)
    .eq('author_id', profileId)
    .not('media_paths', 'is', null)
    .order('created_at', { ascending: false })
    .limit(limit * 2)

  const filtered = ((data ?? []) as Post[]).filter((post) => post.media_paths.length > 0).slice(0, limit)
  const posts = await hydrateReposts(filtered)
  return attachViewerState(posts)
}

/** التدوينة المثبّتة أعلى الملف الشخصي، إن وُجدت وظهرت للزائر */
export async function fetchPinnedPost(profile: Profile): Promise<PostWithAuthor | null> {
  if (!profile.pinned_post_id) return null

  const post = await fetchPostById(profile.pinned_post_id)
  if (!post || post.hidden || post.author_id !== profile.id) return null
  return post
}

/** ملف شخصي بالمعرّف */
export async function fetchProfileById(id: string): Promise<Profile | null> {
  const supabase = await createClient()
  return selectProfileFull(supabase, 'id', id)
}

/** ملف شخصي باسم المستخدم */
export async function fetchProfileByUsername(username: string): Promise<Profile | null> {
  const supabase = await createClient()
  return selectProfileFull(supabase, 'username', username.replace(/^@/, '').toLowerCase())
}

export type ProfileTab = 'posts' | 'replies' | 'media' | 'likes'

/** محتويات تبويبات الملف الشخصي */
export async function fetchProfileTab(
  profile: Profile,
  tab: ProfileTab,
  viewerId: string | null,
): Promise<PostWithAuthor[]> {
  const supabase = await createClient()

  if (tab === 'likes') {
    return fetchLikedPosts(profile.id)
  }

  if (tab === 'replies') {
    const { data } = await supabase
      .from('posts')
      .select(POST_FIELDS)
      .eq('author_id', profile.id)
      .not('parent_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(40)

    const replies = (data ?? []) as Post[]
    const parentIds = Array.from(
      new Set(replies.map((reply) => reply.parent_id).filter(Boolean) as string[]),
    )

    const parents = new Map<string, Post>()
    let parentAuthorIds: string[] = []

    if (parentIds.length > 0) {
      const { data: parentRows } = await supabase.from('posts').select(POST_FIELDS).in('id', parentIds)
      for (const parent of (parentRows ?? []) as Post[]) parents.set(parent.id, parent)
      parentAuthorIds = Array.from(
        new Set(((parentRows ?? []) as Post[]).map((parent) => parent.author_id)),
      )
    }

    const parentAuthorMap = new Map<string, Pick<Profile, 'username' | 'full_name'>>()
    if (parentAuthorIds.length > 0) {
      const { data: parentAuthors } = await supabase
        .from('profiles')
        .select('id, username, full_name')
        .in('id', parentAuthorIds)
      for (const author of (parentAuthors ?? []) as Profile[]) {
        parentAuthorMap.set(author.id, { username: author.username, full_name: author.full_name })
      }
    }

    const withAuthors = await attachAuthors(replies)
    const hydrated = await attachViewerState(withAuthors)

    return hydrated.map((reply) => {
      const parent = parents.get(reply.parent_id as string)
      return {
        ...reply,
        original: parent ?? null,
        parent_author: parent ? (parentAuthorMap.get(parent.author_id) ?? null) : null,
      }
    })
  }

  if (tab === 'media') {
    // الفلترة داخل قاعدة البيانات عبر العمود المحسوب has_media،
    // وإلا ظهر تبويب الوسائط فارغاً لمن تجاوزت تدويناته أربعين.
    const { data } = await supabase
      .from('posts')
      .select(POST_FIELDS)
      .eq('author_id', profile.id)
      .eq('has_media', true)
      .order('created_at', { ascending: false })
      .limit(40)

    const posts = await hydrateReposts((data ?? []) as Post[])
    return attachViewerState(posts)
  }

  const { data } = await supabase
    .from('posts')
    .select(POST_FIELDS)
    .eq('author_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(40)

  const rows = (data ?? []) as Post[]

  // تبويب التدوينات: المنشورات الرئيسية + إعادة النشر
  const filtered = rows.filter((post) => post.parent_id === null)
  const posts = await hydrateReposts(filtered)
  return attachViewerState(posts)
}

/** قائمة المتابِعين أو المتابَعين */
export async function fetchConnections(profileId: string, kind: 'followers' | 'following'): Promise<Profile[]> {
  const supabase = await createClient()

  // المتابِع لملف: صفوف يكون فيها following_id = صاحب الملف
  // المتابَع من الصف: صفوف يكون فيها follower_id = صاحب الملف
  let ids: string[] = []
  if (kind === 'followers') {
    const { data } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', profileId)
    ids = (data ?? []).map((row) => row.follower_id)
  } else {
    const { data } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', profileId)
    ids = (data ?? []).map((row) => row.following_id)
  }

  if (ids.length === 0) return []

  const { data: profiles } = await supabase.from('profiles').select(PROFILE_FIELDS).in('id', ids)
  const map = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
  return ids.map((id) => map.get(id)).filter(Boolean) as Profile[]
}

/** هل يتابع المستخدم الحالي هذا الحساب؟ */
export async function isFollowing(followerId: string, followingId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', followerId)
    .eq('following_id', followingId)
    .maybeSingle()
  return Boolean(data)
}

/** هل بين الحسابين حظر؟ */
export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('is_blocked_between', { a, b })
  return Boolean(data)
}

/** هل يتابعني هذا الحساب؟ */
export async function followsViewer(profileId: string, viewerId: string): Promise<boolean> {
  return isFollowing(profileId, viewerId)
}
