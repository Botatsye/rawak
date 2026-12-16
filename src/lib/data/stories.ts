import type { Story, StoryView } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import { publicMediaUrl } from '@/lib/storage'

export interface StoryAuthor {
  id: string
  username: string
  full_name: string
  avatar_path: string | null
  is_verified: boolean
}

export interface StoryItem {
  id: string
  userId: string
  mediaPath: string
  mediaUrl: string | null
  caption: string
  createdAt: string
  expiresAt: string
}

export interface StoryGroup {
  user: StoryAuthor
  stories: StoryItem[]
  /** هل شاهد المشاهد كل قصص هذا الحساب؟ */
  seen: boolean
}

export interface StoriesResult {
  groups: StoryGroup[]
  /** true عندما لا يكون جدول stories مُطبّقاً في قاعدة البيانات بعد */
  unavailable: boolean
}

/**
 * القصص النشطة خلال 24 ساعة مع بيانات أصحابها وحالة مشاهدتها.
 * ثلاث استعلامات ثابتة مهما كان عدد القصص (بلا N+1).
 */
export async function fetchActiveStories(viewerId: string | null): Promise<StoriesResult> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('stories')
    .select('*')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true })

  if (error) {
    // الجدول غير مُطبّق بعد: نعود بهدوء بدل كسر الصفحة الرئيسية
    if (error.code === '42P01' || error.code === 'PGRST205') {
      return { groups: [], unavailable: true }
    }
    console.error('تعذّر تحميل القصص:', error.message)
    return { groups: [], unavailable: false }
  }

  const rows = (data ?? []) as Story[]
  if (rows.length === 0) return { groups: [], unavailable: false }

  const userIds = Array.from(new Set(rows.map((row) => row.user_id)))
  const storyIds = rows.map((row) => row.id)

  const [profilesResult, viewsResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, full_name, avatar_path, is_verified')
      .in('id', userIds),
    viewerId
      ? supabase
          .from('story_views')
          .select('story_id, viewer_id')
          .eq('viewer_id', viewerId)
          .in('story_id', storyIds)
      : Promise.resolve({ data: [] as Pick<StoryView, 'story_id' | 'viewer_id'>[] }),
  ])

  const profileMap = new Map(
    (profilesResult.data ?? []).map((profile) => [profile.id, profile]),
  )
  const seenIds = new Set(
    ((viewsResult.data ?? []) as Pick<StoryView, 'story_id' | 'viewer_id'>[]).map(
      (view) => view.story_id,
    ),
  )

  const grouped = new Map<string, StoryGroup>()

  for (const row of rows) {
    const profile = profileMap.get(row.user_id)
    if (!profile) continue

    const item: StoryItem = {
      id: row.id,
      userId: row.user_id,
      mediaPath: row.media_url,
      mediaUrl: publicMediaUrl(row.media_url, 'stories'),
      caption: row.caption,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    }

    const existing = grouped.get(row.user_id)
    if (existing) {
      existing.stories.push(item)
      if (!seenIds.has(item.id)) existing.seen = false
      continue
    }

    grouped.set(row.user_id, {
      user: {
        id: profile.id,
        username: profile.username,
        full_name: profile.full_name,
        avatar_path: profile.avatar_path,
        is_verified: profile.is_verified,
      },
      stories: [item],
      seen: seenIds.has(item.id),
    })
  }

  const groups = Array.from(grouped.values())
  const ownIndex = viewerId ? groups.findIndex((group) => group.user.id === viewerId) : -1

  groups.sort((a, b) => {
    if (a.user.id === viewerId) return -1
    if (b.user.id === viewerId) return 1

    const aLast = a.stories[a.stories.length - 1]?.createdAt ?? ''
    const bLast = b.stories[b.stories.length - 1]?.createdAt ?? ''

    if (a.seen !== b.seen) return a.seen ? 1 : -1
    return bLast.localeCompare(aLast)
  })

  if (ownIndex > -1) {
    const [own] = groups.splice(
      groups.findIndex((group) => group.user.id === viewerId),
      1,
    )
    if (own) groups.unshift(own)
  }

  return { groups, unavailable: false }
}
