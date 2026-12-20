import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Hash } from 'lucide-react'

import { AppShell } from '@/components/layout/AppShell'
import { EmptyState } from '@/components/ui/EmptyState'
import { PostCard } from '@/components/post/PostCard'
import { InfiniteFeed, type FeedCursor } from '@/components/feed/InfiniteFeed'
import { fetchHashtagPosts } from '@/lib/data/feed'
import { getCurrentUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** فكّ ترميز الوسم بأمان: رابط تالف لا يُسقط الصفحة */
function decodeTag(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>
}): Promise<Metadata> {
  const { tag } = await params
  const clean = decodeTag(tag).replace(/^#/, '')
  return {
    title: `#${clean}`,
    description: `كل التدوينات التي تحمل الوسم #${clean} داخل رَواق.`,
  }
}

export default async function HashtagPage({
  params,
}: {
  params: Promise<{ tag: string }>
}) {
  const { tag } = await params
  const clean = decodeTag(tag).replace(/^#/, '').toLowerCase()

  const user = await getCurrentUser()
  const result = await fetchHashtagPosts(clean, 15)
  const posts = result.posts
  const cursor: FeedCursor | null = result.nextCursor

  return (
    <AppShell>
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/95 px-4 py-4 backdrop-blur-md sm:px-5">
        <Link
          href="/explore?tab=tags"
          className="inline-flex items-center gap-1 text-[12px] text-ink-muted hover:text-accent-text"
        >
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          الاستكشاف
        </Link>
        <h1 className="mt-1 flex items-center gap-2 text-[17px] font-semibold text-ink">
          <Hash className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
          <span>#{clean}</span>
        </h1>
        <p className="mt-0.5 text-[12px] text-ink-muted">
          {posts.length > 0
            ? `${posts.length} تدويناً في هذا الوسم`
            : 'تدوينات هذا الوسم'}
        </p>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          icon={Hash}
          title="لا توجد تدوينات بهذا الوسم"
          description="كن أول من يكتب حول هذا الموضوع، وشارك فكرتك مع مجتمع رَواق."
        />
      ) : (
        <InfiniteFeed
          mode="hashtag"
          tag={clean}
          initialPosts={posts}
          initialCursor={cursor}
          viewerId={user?.id ?? null}
          emptyState={
            <EmptyState
              icon={Hash}
              title="لا توجد تدوينات بهذا الوسم"
              description="كن أول من يكتب حول هذا الموضوع."
            />
          }
        />
      )}
    </AppShell>
  )
}
