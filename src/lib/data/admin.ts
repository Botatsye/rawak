import { createClient } from '@/lib/supabase/server'

export interface AdminStats {
  users: number
  posts: number
  openReports: number
  suspended: number
  activeStories: number
}

export interface AdminReportRow {
  id: string
  category: string
  notes: string
  status: string
  createdAt: string
  reporterName: string
  reporterUsername: string
  targetType: 'post' | 'story' | 'user'
  targetId: string
  targetExcerpt: string
  targetAuthorName: string
  targetAuthorUsername: string
}

export interface AdminUserRow {
  id: string
  username: string
  fullName: string
  role: 'user' | 'moderator' | 'admin'
  isSuspended: boolean
  suspendedUntil: string | null
  suspendReason: string | null
  createdAt: string
  postCount: number
}

export interface AdminLogRow {
  id: string
  action: string
  targetType: string
  targetId: string | null
  reason: string
  createdAt: string
  actorName: string
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('admin_overview')
  const row = data?.[0]
  return {
    users: Number(row?.users ?? 0),
    posts: Number(row?.posts ?? 0),
    openReports: Number(row?.open_reports ?? 0),
    suspended: Number(row?.suspended ?? 0),
    activeStories: Number(row?.active_stories ?? 0),
  }
}

export async function fetchAdminReports(status: 'open' | 'all' = 'open'): Promise<AdminReportRow[]> {
  const supabase = await createClient()
  let query = supabase
    .from('reports')
    .select('id, reporter_id, post_id, reported_user_id, story_id, category, notes, status, created_at')
    .order('created_at', { ascending: false })
    .limit(60)
  if (status === 'open') query = query.eq('status', 'open')
  const { data: reports, error } = await query
  if (error || !reports?.length) return []

  const postIds = [...new Set(reports.map((r) => r.post_id).filter(Boolean) as string[])]
  const storyIds = [...new Set(reports.map((r) => r.story_id).filter(Boolean) as string[])]
  const userIds = [
    ...new Set([
      ...reports.map((r) => r.reporter_id),
      ...reports.map((r) => r.reported_user_id).filter(Boolean) as string[],
    ]),
  ]

  const [postsRes, storiesRes] = await Promise.all([
    postIds.length ? supabase.from('posts').select('id, author_id, body').in('id', postIds) : Promise.resolve({ data: [] }),
    storyIds.length ? supabase.from('stories').select('id, user_id, caption').in('id', storyIds) : Promise.resolve({ data: [] }),
  ])
  const posts = (postsRes.data ?? []) as { id: string; author_id: string; body: string }[]
  const stories = (storiesRes.data ?? []) as { id: string; user_id: string; caption: string }[]
  const authorIds = [...new Set([...userIds, ...posts.map((p) => p.author_id), ...stories.map((s) => s.user_id)])]
  const { data: profiles } = authorIds.length
    ? await supabase.from('profiles').select('id, username, full_name').in('id', authorIds)
    : { data: [] }
  const profileMap = new Map(((profiles ?? []) as { id: string; username: string; full_name: string }[]).map((p) => [p.id, p]))
  const postMap = new Map(posts.map((p) => [p.id, p]))
  const storyMap = new Map(stories.map((s) => [s.id, s]))

  return reports.map((r) => {
    const reporter = profileMap.get(r.reporter_id)
    const post = r.post_id ? postMap.get(r.post_id) : undefined
    const story = r.story_id ? storyMap.get(r.story_id) : undefined
    const authorId = post?.author_id ?? story?.user_id ?? r.reported_user_id ?? ''
    const author = profileMap.get(authorId)
    return {
      id: r.id,
      category: r.category,
      notes: r.notes,
      status: r.status,
      createdAt: r.created_at,
      reporterName: reporter?.full_name ?? 'مستخدم',
      reporterUsername: reporter?.username ?? 'unknown',
      targetType: post ? 'post' : story ? 'story' : 'user',
      targetId: post?.id ?? story?.id ?? authorId,
      targetExcerpt: post ? post.body.slice(0, 180) : story ? story.caption || 'قصة بلا نص' : author ? `حساب @${author.username}` : '—',
      targetAuthorName: author?.full_name ?? 'غير معروف',
      targetAuthorUsername: author?.username ?? 'unknown',
    }
  })
}

export async function fetchAdminUsers(query = ''): Promise<AdminUserRow[]> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('admin_list_users', { p_query: query.trim() })
  const rows = (data ?? []) as {
    id: string
    username: string
    full_name: string
    role: 'user' | 'moderator' | 'admin'
    is_suspended: boolean
    suspended_until: string | null
    suspend_reason: string | null
    created_at: string
    post_count: number
  }[]
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role ?? 'user',
    isSuspended: Boolean(row.is_suspended) && (!row.suspended_until || new Date(row.suspended_until).getTime() > Date.now()),
    suspendedUntil: row.suspended_until,
    suspendReason: row.suspend_reason,
    createdAt: row.created_at,
    postCount: row.post_count,
  }))
}

export async function fetchAdminLogs(): Promise<AdminLogRow[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('moderation_logs')
    .select('id, actor_id, action, target_type, target_id, reason, created_at')
    .order('created_at', { ascending: false })
    .limit(40)
  const rows = data ?? []
  if (!rows.length) return []
  const actorIds = [...new Set(rows.map((r) => r.actor_id))]
  const { data: profiles } = await supabase.from('profiles').select('id, full_name').in('id', actorIds)
  const names = new Map(((profiles ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name]))
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    targetType: r.target_type,
    targetId: r.target_id,
    reason: r.reason,
    createdAt: r.created_at,
    actorName: names.get(r.actor_id) ?? 'مشرف',
  }))
}
