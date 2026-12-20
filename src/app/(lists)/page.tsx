import { cache, Suspense } from 'react'
import Link from 'next/link'
import { Compass } from 'lucide-react'

import { AppShell } from '@/components/layout/AppShell'
import { FeedTabs, type FeedMode } from '@/components/feed/FeedTabs'
import { InfiniteFeed } from '@/components/feed/InfiniteFeed'
import { PostComposer } from '@/components/post/PostComposer'
import { FeedSkeleton } from '@/components/post/PostSkeleton'
import { StoriesBar } from '@/components/stories/StoriesBar'
import { EmptyState } from '@/components/ui/EmptyState'
import {
  fetchFollowingFeed,
  fetchForYouFeed,
  fetchGuestFeed,
  fetchSuggestedFeed,
} from '@/lib/data/feed'
import { fetchActiveStories, type StoryAuthor } from '@/lib/data/stories'
import { createClient, getCurrentUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// نفس المستخدم يُقرأ مرة واحدة داخل الطلب الواحد رغم تعدّد المكوّنات الخادمية
const getViewer = cache(getCurrentUser)

/** بيانات صاحب القصة وعدد المتابَعين للمستخدم المسجّل */
async function fetchViewerMeta(userId: string): Promise<{
  currentStoryUser: StoryAuthor | null
  followingCount: number
}> {
  const supabase = await createClient()
  const [profileResult, countResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, full_name, avatar_path, is_verified')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('follower_id', userId),
  ])

  return {
    currentStoryUser: profileResult.data ?? null,
    followingCount: countResult.count ?? 0,
  }
}

/** تبويبات الخلاصة مع عدّاد المتابَعين؛ تُبثّ بعد ظهور التبويبات فوراً */
async function FeedTabsWithCount({ mode }: { mode: FeedMode }) {
  const user = await getViewer()
  let followingCount = 0

  if (user) {
    const supabase = await createClient()
    const { count } = await supabase
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('follower_id', user.id)
    followingCount = count ?? 0
  }

  return <FeedTabs mode={mode} followingCount={followingCount} />
}

/** هيكل مؤقت للقصص والخلاصة أثناء البث */
function HomeFeedFallback() {
  return (
    <>
      <div
        aria-hidden="true"
        className="border-b border-line bg-surface/30 px-4 py-3.5"
      >
        <div className="flex gap-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <div className="shimmer-sweep h-[62px] w-[62px] rounded-full bg-surface-raised" />
              <div className="shimmer-sweep h-2.5 w-12 rounded-[3px] bg-surface-raised" />
            </div>
          ))}
        </div>
      </div>
      <FeedSkeleton count={3} />
    </>
  )
}

/**
 * محتوى الخلاصة: يُبثّ داخل Suspense حتى يصل الهيكل والترويسة للمتصفح أولاً.
 * الخلاصة والقصص وبيانات المستخدم تُجلب بالتوازي.
 */
async function HomeFeed({ mode }: { mode: FeedMode }) {
  const user = await getViewer()

  const feedPromise =
    mode === 'following' && user
      ? fetchFollowingFeed(15)
      : mode === 'suggested'
        ? user
          ? fetchSuggestedFeed(15)
          : fetchGuestFeed('suggested', 15)
        : user
          ? fetchForYouFeed(15)
          : fetchGuestFeed('for_you', 15)

  const [feed, stories, viewerMeta] = await Promise.all([
    feedPromise,
    fetchActiveStories(user?.id ?? null),
    user ? fetchViewerMeta(user.id) : Promise.resolve(null),
  ])

  const { posts, nextCursor } = feed
  const currentStoryUser = viewerMeta?.currentStoryUser ?? null

  return (
    <>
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
        initialCursor={nextCursor}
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
    </>
  )
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  const mode: FeedMode = tab === 'following' ? 'following' : tab === 'suggested' ? 'suggested' : 'for_you'

  return (
    <AppShell>
      <Suspense fallback={<FeedTabs mode={mode} />}>
        <FeedTabsWithCount mode={mode} />
      </Suspense>

      <Suspense fallback={<HomeFeedFallback />}>
        <HomeFeed mode={mode} />
      </Suspense>
    </AppShell>
  )
}
