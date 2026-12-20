import Link from 'next/link'
import { Hash, ScrollText } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { FollowButton } from '@/components/explore/FollowButton'
import { SearchBox } from '@/components/explore/SearchBox'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { fetchSuggestedAccounts, fetchTrendingHashtags } from '@/lib/data/feed'
import { publicMediaUrl } from '@/lib/storage'

/** عمود الاستكشاف الأيسر — يلتف على الشاشات المتوسطة */
export async function DiscoveryRail() {
  const [trending, suggested] = await Promise.all([
    fetchTrendingHashtags(6),
    fetchSuggestedAccounts(4),
  ])

  return (
    <aside
      aria-label="الاستكشاف"
      className="sticky top-0 hidden h-screen w-[300px] shrink-0 overflow-y-auto border-s border-line px-4 py-5 lg:block"
    >
      <SearchBox placeholder="ابحث عن تدوينة أو حساب…" />

      <section className="mt-6">
        <h2 className="mb-3 flex items-center gap-2 px-1 text-[13px] font-semibold text-ink-soft">
          <Hash className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
          الوسوم النشطة
        </h2>

        {trending.length === 0 ? (
          <p className="px-1 text-[12px] leading-relaxed text-ink-faint">
            لا توجد وسوم نشطة بعد؛ انشر تدوينة تحمل وسماً لتظهر هنا.
          </p>
        ) : (
          <ul className="flex flex-col">
            {trending.map((item) => (
              <li key={item.tag}>
                <Link
                  href={`/explore/${encodeURIComponent(item.tag)}`}
                  className="flex items-center justify-between gap-2 rounded-editorial px-1 py-2 transition hover:bg-surface"
                >
                  <span className="truncate text-[13px] text-ink-soft">#{item.tag}</span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-faint">
                    {item.posts_count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 px-1 text-[13px] font-semibold text-ink-soft">أقلام يُنصح بمتابعتها</h2>

        {suggested.length === 0 ? (
          <p className="px-1 text-[12px] leading-relaxed text-ink-faint">
            لا توجد اقتراحات حالياً؛ عد لاحقاً أو تصفّح الاستكشاف.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {suggested.map((profile) => (
              <li key={profile.id} className="flex items-center gap-2.5">
                <Link href={`/profile/${profile.username}`}>
                  <Avatar
                    src={publicMediaUrl(profile.avatar_path, 'avatars')}
                    name={profile.full_name}
                    size={36}
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Link
                      href={`/profile/${profile.username}`}
                      className="truncate text-[13px] font-medium text-ink transition hover:text-accent-text"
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

      <footer className="mt-8 border-t border-line pt-4">
        <Link
          href="/charter"
          className="flex items-center gap-2 rounded-editorial px-1 py-2 text-[12px] text-ink-muted transition hover:bg-surface hover:text-ink"
        >
          <ScrollText className="h-4 w-4" strokeWidth={1.75} />
          ميثاق رَواق
        </Link>
        <p className="mt-3 px-1 text-[11px] leading-relaxed text-ink-faint">
          رَواق مساحةٌ للفكر الهادئ. نلتزم بميثاقٍ أخلاقي يحفظ كرامة الجميع.
        </p>
      </footer>
    </aside>
  )
}
