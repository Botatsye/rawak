import type { Metadata } from 'next'
import Link from 'next/link'
import { Hash, Search as SearchIcon, User as UserIcon } from 'lucide-react'

import { AppShell } from '@/components/layout/AppShell'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { FollowButton } from '@/components/explore/FollowButton'
import { PostCard } from '@/components/post/PostCard'
import { SearchBox } from '@/components/explore/SearchBox'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { fetchSuggestedAccounts, fetchTrendingHashtags, searchPosts, searchProfiles } from '@/lib/data/feed'
import { getCurrentUser } from '@/lib/supabase/server'
import { publicMediaUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'استكشف',
  description: 'ابحث في التدوينات والحسابات والوسوم داخل رَواق، واكتشف الوسوم النشطة.',
}

type ExploreTab = 'posts' | 'people' | 'tags'

const TABS: { key: ExploreTab; label: string; icon: typeof Hash }[] = [
  { key: 'posts', label: 'التدوينات', icon: SearchIcon },
  { key: 'people', label: 'الأشخاص', icon: UserIcon },
  { key: 'tags', label: 'الوسوم', icon: Hash },
]

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>
}) {
  const { q, tab } = await searchParams
  const query = (q ?? '').trim()
  const activeTab: ExploreTab =
    tab === 'people' || tab === 'tags' ? (tab as ExploreTab) : 'posts'

  const user = await getCurrentUser()

  const [posts, people, trending] = await Promise.all([
    query.length >= 2 && activeTab === 'posts' ? searchPosts(query, 30) : Promise.resolve([]),
    query.length >= 2 && activeTab === 'people' ? searchProfiles(query, 20) : Promise.resolve([]),
    fetchTrendingHashtags(12),
  ])

  const suggested = query.length >= 2 ? await fetchSuggestedAccounts(4) : []

  // الوسوم المطابقة للاستعلام: من نتائج التدوينات + الوسوم النشطة
  const matchingTags: { tag: string; count: number }[] = []
  if (query.length >= 2 && activeTab === 'tags') {
    const seen = new Map<string, number>()
    const matchedPosts = await searchPosts(query, 50)
    for (const post of matchedPosts) {
      for (const tag of post.hashtags ?? []) {
        seen.set(tag, (seen.get(tag) ?? 0) + 1)
      }
    }
    for (const item of trending) {
      if (!seen.has(item.tag)) seen.set(item.tag, item.posts_count)
    }
    const needle = query.replace(/^#/, '').toLowerCase()
    for (const [tag, count] of seen) {
      if (tag.toLowerCase().includes(needle)) {
        matchingTags.push({ tag, count })
      }
    }
    matchingTags.sort((a, b) => b.count - a.count)
  }

  const buildTabHref = (key: ExploreTab) => {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (key !== 'posts') params.set('tab', key)
    const search = params.toString()
    return search ? `/explore?${search}` : '/explore'
  }

  return (
    <AppShell>
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/92 backdrop-blur-md">
        <div className="px-4 py-3 sm:px-5">
          <h1 className="mb-3 text-[17px] font-semibold text-ink">استكشف</h1>
          <SearchBox initialValue={query} placeholder="ابحث عن تدوينة أو حساب أو وسم…" />
        </div>

        <div className="flex items-center overflow-x-auto">
          {TABS.map((item) => (
            <Link
              key={item.key}
              href={buildTabHref(item.key)}
              aria-current={activeTab === item.key ? 'page' : undefined}
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 text-[13px] transition',
                activeTab === item.key
                  ? 'border-b-2 border-accent text-ink'
                  : 'border-b-2 border-transparent text-ink-muted hover:text-ink-soft',
              )}
            >
              <item.icon className="h-3.5 w-3.5" strokeWidth={1.75} />
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      {query.length < 2 ? (
        <div>
          {activeTab === 'tags' ? (
            <section className="px-4 py-5 sm:px-5">
              <h2 className="mb-3 text-[14px] font-semibold text-ink-soft">الوسوم النشطة</h2>
              {trending.length === 0 ? (
                <EmptyState
                  icon={Hash}
                  title="لا توجد وسوم نشطة"
                  description="الوسوم تظهر هنا عند نشر تدوينات تحملها."
                />
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {trending.map((item) => (
                    <li key={item.tag}>
                      <Link
                        href={`/explore/${encodeURIComponent(item.tag)}`}
                        className="flex items-center justify-between rounded-editorial border border-line px-3.5 py-2.5 transition hover:border-line-strong hover:bg-surface"
                      >
                        <span className="text-[13px] text-ink-soft">#{item.tag}</span>
                        <span className="font-mono text-[11px] text-ink-faint">
                          {item.posts_count} تدوينات
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : activeTab === 'people' ? (
            <section className="px-4 py-5 sm:px-5">
              <h2 className="mb-3 text-[14px] font-semibold text-ink-soft">حسابات مقترحة</h2>
              {suggested.length === 0 ? (
                <EmptyState
                  icon={UserIcon}
                  title="لا توجد اقتراحات"
                  description="تابع حسابات جديدة لتظهر هنا."
                />
              ) : (
                <ul className="space-y-3">
                  {suggested.map((profile) => (
                    <li key={profile.id} className="flex items-center gap-3">
                      <Avatar
                        src={publicMediaUrl(profile.avatar_path, 'avatars')}
                        name={profile.full_name}
                        size={42}
                      />
                      <div className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Link
                            href={`/profile/${profile.username}`}
                            className="truncate text-[14px] font-medium text-ink hover:text-accent"
                          >
                            {profile.full_name}
                          </Link>
                          {profile.is_verified ? <VerifiedBadge size="sm" /> : null}
                        </span>
                        <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                          @{profile.username}
                        </span>
                      </div>
                      <FollowButton profileId={profile.id} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <EmptyState
              icon={SearchIcon}
              title="ابدأ البحث"
              description="اكتب كلمة أو وسماً أو اسم حساب للبحث داخل رَواق."
              action={
                <Link href="/explore?tab=tags" className="btn-ghost">
                  تصفّح الوسوم النشطة
                </Link>
              }
            />
          )}
        </div>
      ) : activeTab === 'people' ? (
        people.length === 0 ? (
          <EmptyState
            icon={UserIcon}
            title="لا توجد نتائج"
            description={`لم نجد حسابات تطابق «${query}». جرّب كلمة أخرى.`}
          />
        ) : (
          <ul className="divide-y divide-line border-b border-line">
            {people.map((profile) => (
              <li key={profile.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                <Avatar
                  src={publicMediaUrl(profile.avatar_path, 'avatars')}
                  name={profile.full_name}
                  size={44}
                />
                <div className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Link
                      href={`/profile/${profile.username}`}
                      className="truncate text-[14px] font-semibold text-ink hover:text-accent"
                    >
                      {profile.full_name}
                    </Link>
                    {profile.is_verified ? <VerifiedBadge size="sm" /> : null}
                  </span>
                  <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                    @{profile.username}
                  </span>
                  {profile.bio ? (
                    <p className="mt-1 line-clamp-1 text-[12px] text-ink-muted">{profile.bio}</p>
                  ) : null}
                </div>
                <FollowButton profileId={profile.id} />
              </li>
            ))}
          </ul>
        )
      ) : activeTab === 'tags' ? (
        matchingTags.length === 0 ? (
          <EmptyState
            icon={Hash}
            title="لا توجد وسوم مطابقة"
            description={`لم نجد وسماً يطابق «${query}». جرّب كلمة أخرى أو تصفّح الوسوم النشطة.`}
            action={
              <Link href="/explore?tab=tags" className="btn-ghost">
                تصفّح الوسوم النشطة
              </Link>
            }
          />
        ) : (
          <section className="px-4 py-5 sm:px-5">
            <h2 className="mb-3 text-[14px] font-semibold text-ink-soft">وسوم مطابقة</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {matchingTags.map((item) => (
                <li key={item.tag}>
                  <Link
                    href={`/explore/${encodeURIComponent(item.tag)}`}
                    className="flex items-center justify-between rounded-editorial border border-line px-3.5 py-2.5 transition hover:border-line-strong hover:bg-surface"
                  >
                    <span className="text-[13px] text-ink-soft">#{item.tag}</span>
                    <span className="font-mono text-[11px] text-ink-faint">{item.count} تدوينات</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : posts.length === 0 ? (
        <EmptyState
          icon={SearchIcon}
          title="لا توجد نتائج"
          description={`لم نجد تدوينات تطابق «${query}». جرّب كلمات أخرى أو تصفّح الوسوم النشطة.`}
          action={
            <Link href="/explore?tab=people" className="btn-ghost">
              ابحث في الأشخاص
            </Link>
          }
        />
      ) : (
        <div className="divide-y divide-line border-b border-line">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} viewerId={user?.id ?? null} />
          ))}
        </div>
      )}
    </AppShell>
  )
}
