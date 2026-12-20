'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'

import { NewPostsPill } from '@/components/feed/NewPostsPill'
import { PullToRefresh } from '@/components/feed/PullToRefresh'
import { PostCard } from '@/components/post/PostCard'
import { PostSkeleton } from '@/components/post/PostSkeleton'
import { hydrateClientPosts } from '@/lib/data/client'
import type { Post, PostWithAuthor } from '@/lib/database.types'
import { NEW_POSTS_EVENT } from '@/lib/realtime/useRealtimeBadges'
import { createClient } from '@/lib/supabase/client'

export interface FeedCursor {
  score?: number | null
  createdAt?: string | null
  id?: string | null
}

type FeedMode = 'for_you' | 'following' | 'hashtag' | 'suggested'

interface InfiniteFeedProps {
  mode: FeedMode
  /** الوسم المطلوب عند mode = hashtag */
  tag?: string
  initialPosts: PostWithAuthor[]
  initialCursor: FeedCursor | null
  viewerId: string | null
  /** حالة فارغة بديلة (مثلاً: لا تتابع أحداً بعد) */
  emptyState?: React.ReactNode
  pageSize?: number
}

const PAGE_SIZE = 15

async function fetchPage(
  mode: FeedMode,
  tag: string | undefined,
  cursor: FeedCursor | null,
  limit: number,
  viewerId: string | null,
): Promise<{ posts: PostWithAuthor[]; nextCursor: FeedCursor | null }> {
  const supabase = createClient()
  let rows: (Post & { score?: number })[] = []
  let nextCursor: FeedCursor | null = null

  if (mode === 'suggested') {
    const { data, error } = await supabase.rpc('get_suggested_feed', {
      p_limit: limit,
      p_cursor_score: cursor?.score ?? null,
      p_cursor_created: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
    })
    if (error) throw error

    rows = (data ?? []) as (Post & { score?: number })[]
    const last = rows[rows.length - 1]
    nextCursor =
      rows.length === limit && last
        ? { score: last.score ?? null, createdAt: last.created_at, id: last.id }
        : null
  } else if (mode === 'for_you') {
    const { data, error } = await supabase.rpc('get_for_you_feed', {
      p_limit: limit,
      p_cursor_score: cursor?.score ?? null,
      p_cursor_created: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
    })
    if (error) throw error

    rows = (data ?? []) as (Post & { score?: number })[]
    const last = rows[rows.length - 1]
    nextCursor =
      rows.length === limit && last
        ? { score: last.score ?? null, createdAt: last.created_at, id: last.id }
        : null
  } else if (mode === 'hashtag') {
    const { data, error } = await supabase.rpc('get_hashtag_posts', {
      p_tag: tag ?? '',
      p_limit: limit,
      p_cursor_created: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
    })
    if (error) throw error

    rows = (data ?? []) as Post[]
    const last = rows[rows.length - 1]
    nextCursor =
      rows.length === limit && last ? { createdAt: last.created_at, id: last.id } : null
  } else {
    const { data, error } = await supabase.rpc('get_following_feed', {
      p_limit: limit,
      p_cursor_created: cursor?.createdAt ?? null,
      p_cursor_id: cursor?.id ?? null,
    })
    if (error) throw error

    rows = (data ?? []) as Post[]
    const last = rows[rows.length - 1]
    nextCursor =
      rows.length === limit && last ? { createdAt: last.created_at, id: last.id } : null
  }

  if (rows.length === 0) return { posts: [], nextCursor: null }

  const hydrated = await hydrateClientPosts(rows, viewerId)
  return { posts: hydrated, nextCursor }
}

/** قائمة الخلاصة: تحميل لا نهائي بدفعات 15، سحب للتحديث، وشريط تدوينات جديدة. */
export function InfiniteFeed({
  mode,
  tag,
  initialPosts,
  initialCursor,
  viewerId,
  emptyState,
  pageSize = PAGE_SIZE,
}: InfiniteFeedProps) {
  const [posts, setPosts] = useState<PostWithAuthor[]>(initialPosts)
  const [cursor, setCursor] = useState<FeedCursor | null>(initialCursor)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newCount, setNewCount] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  const sentinelRef = useRef<HTMLDivElement>(null)
  const feedKeyRef = useRef('')
  const paginatedRef = useRef(false)
  const loadingRef = useRef(false)
  const cursorRef = useRef(cursor)
  const postsRef = useRef(posts)

  cursorRef.current = cursor
  postsRef.current = posts

  const feedKey = `${mode}|${tag ?? ''}`

  // إعادة التحقق من الخادم بعد كل تفاعل لا تعيد ضبط الصفحة الأولى، بل تدمج الجديد فقط.
  useEffect(() => {
    const feedChanged = feedKeyRef.current !== feedKey
    feedKeyRef.current = feedKey

    if (feedChanged) {
      paginatedRef.current = false
      setPosts(initialPosts)
      setCursor(initialCursor)
      setNewCount(0)
      return
    }

    setPosts((previous) => {
      if (previous.length === 0) return initialPosts
      const known = new Set(previous.map((post) => post.id))
      const fresh = initialPosts.filter((post) => !known.has(post.id))
      return fresh.length > 0 ? [...fresh, ...previous] : previous
    })

    if (!paginatedRef.current) setCursor(initialCursor)
  }, [feedKey, initialPosts, initialCursor])

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !cursorRef.current) return
    loadingRef.current = true
    setLoading(true)
    setError(null)

    try {
      const result = await fetchPage(mode, tag, cursorRef.current, pageSize, viewerId)
      if (result.posts.length === 0) {
        setCursor(null)
        return
      }

      setPosts((previous) => {
        const seen = new Set(previous.map((post) => post.id))
        return [...previous, ...result.posts.filter((post) => !seen.has(post.id))]
      })
      paginatedRef.current = true
      setCursor(result.nextCursor)
    } catch {
      setError('تعذّر تحميل المزيد من التدوينات؛ تحقّق من اتصالك ثم أعد المحاولة.')
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }, [mode, pageSize, tag, viewerId])

  // تحديث الصفحة الأولى (سحب للأسفل أو زر «تدوينات جديدة»)
  const refresh = useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    setError(null)

    try {
      const result = await fetchPage(mode, tag, null, pageSize, viewerId)
      setPosts(result.posts)
      setCursor(result.nextCursor)
      paginatedRef.current = true
      setNewCount(0)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('تعذّر تحديث الخلاصة؛ تحقّق من اتصالك ثم أعد المحاولة.')
    } finally {
      setRefreshing(false)
    }
  }, [mode, pageSize, refreshing, tag, viewerId])

  // تدوينات جديدة من الحسابات المتابَعة عبر Realtime
  useEffect(() => {
    const onNewPost = (event: Event) => {
      const post = (event as CustomEvent<{ id?: string; author_id?: string }>).detail
      if (!post?.id) return
      if (postsRef.current.some((entry) => entry.id === post.id)) return
      if (viewerId && post.author_id === viewerId) return
      setNewCount((count) => count + 1)
    }

    window.addEventListener(NEW_POSTS_EVENT, onNewPost)
    return () => window.removeEventListener(NEW_POSTS_EVENT, onNewPost)
  }, [viewerId])

  // تحميل تلقائي عند الاقتراب من نهاية القائمة
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !cursor) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore()
      },
      { rootMargin: '300px 0px' },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [cursor, loadMore])

  if (posts.length === 0 && !loading) {
    return <>{emptyState ?? null}</>
  }

  return (
    <PullToRefresh onRefresh={refresh}>
      <NewPostsPill count={newCount} onClick={() => void refresh()} />

      <div className="divide-y divide-line border-b border-line">
        {posts.map((post, index) => (
          <div
            key={post.id}
            className="stagger-in motion-reduce:animate-none"
            style={{ '--stagger': Math.min(index, 6) } as React.CSSProperties}
          >
            <PostCard post={post} viewerId={viewerId} />
          </div>
        ))}
      </div>

      {loading || refreshing ? (
        <div className="space-y-0">
          <PostSkeleton />
          {loading ? <PostSkeleton /> : null}
        </div>
      ) : null}
      {error ? (
        <div className="px-4 py-6 text-center">
          <p className="text-[13px] text-crimson">{error}</p>
          <button type="button" onClick={() => void loadMore()} className="btn-ghost mt-3">
            إعادة المحاولة
          </button>
        </div>
      ) : null}

      {!loading && !error && cursor ? (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center gap-2 px-4 py-6 text-[13px] text-ink-faint"
        >
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
          جارٍ تحميل المزيد…
        </div>
      ) : null}

      {!loading && !error && !cursor && posts.length > 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-ink-faint">
          وصلت إلى نهاية الخلاصة.
        </p>
      ) : null}
    </PullToRefresh>
  )
}
