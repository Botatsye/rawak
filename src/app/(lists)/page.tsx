import Link from 'next/link'
import { Compass } from 'lucide-react'

import { AppShell } from '@/components/layout/AppShell'
import { InfiniteFeed, type FeedCursor } from '@/components/feed/InfiniteFeed'
import { FeedTabs } from '@/components/feed/FeedTabs'
import { PostComposer } from '@/components/post/PostComposer'
import { StoriesBar } from '@/components/stories/StoriesBar'
import { EmptyState } from '@/components/ui/EmptyState'
import { fetchFollowingFeed, fetchForYouFeed, fetchSuggestedFeed } from '@/lib/data/feed'
import { fetchActiveStories, type StoryAuthor } from '@/lib/data/stories'
import { createClient, getCurrentUser } from '@/lib/supabase/server'
import type { PostWithAuthor } from '@/lib/database.types'

export const dynamic = 'force-dynamic'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const mode = tab === 'following' ? 'following' : tab === 'suggested' ? 'suggested' : 'for_you'

  const user = await getCurrentUser()

  let posts: PostWithAuthor[] = []
  let cursor: FeedCursor | null = null
  let followingCount = 0

  if (mode === 'following' && user) {
    const result = await fetchFollowingFeed(15)
    posts = result.posts
    cursor = result.nextCursor
  } else if (mode === 'suggested') {
    const result = await fetchSuggestedFeed(15)
    posts = result.posts
    cursor = result.nextCursor
  } else {
    const result = await fetchForYouFeed(15)
    posts = result.posts
    cursor = result.nextCursor
  }

  let currentStoryUser: StoryAuthor | null = null

  if (user) {
    const supabase = await createClient()
    const [profileResult, countResult] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, full_name, avatar_path, is_verified')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('follows')
        .select('follower_id', { count: 'exact', head: true })
        .eq('follower_id', user.id),
    ])
    currentStoryUser = profileResult.data ?? null
    followingCount = countResult.count ?? 0
  }

  const stories = await fetchActiveStories(user?.id ?? null)

  return (
    <AppShell>
      <FeedTabs mode={mode} followingCount={followingCount} />

      <StoriesBar
        currentUser={currentStoryUser}
        initialGroups={stories.groups}
        unavailable={stories.unavailable}
      />

      {user ? (
        <div className="border-b border-line px-4 py-4 sm:px-5">
          <PostComposer />
        </div>
      ) : null}

      <InfiniteFeed
        mode={mode}
        initialPosts={posts}
        initialCursor={cursor}
        viewerId={user?.id ?? null}
        emptyState={
          mode === 'following' && user ? (
            <EmptyState
              art="compass"
              title="لا تتابع أحداً بعد"
              description="تابع حسابات تشاركك الاهتمامات لتظهر تدويناتها هنا."
              action={
                <Link href="/explore" className="btn-primary">
                  <Compass className="h-4 w-4" strokeWidth={1.75} />
                  استكشف حسابات
                </Link>
              }
            />
          ) : (
            <EmptyState
              art="arch"
              title="لا توجد تدوينات بعد"
              description="المكان هادئ الآن. اكتب أول تدوينة ليبدأ النقاش."
              action={
                user ? null : (
                  <Link href="/register" className="btn-primary">
                    إنشاء حساب
                  </Link>
                )
              }
            />
          )
        }
      />
    </AppShell>
  )
}
