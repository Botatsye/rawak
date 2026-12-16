import type { Metadata } from 'next'
import Link from 'next/link'

import { AppShell } from '@/components/layout/AppShell'
import { PostCard } from '@/components/post/PostCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { fetchBookmarks } from '@/lib/data/social'
import { getCurrentUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'المحفوظات',
  description: 'تدويناتك المحفوظة على حدة، لا يراها إلا أنت.',
}

export default async function BookmarksPage() {
  const user = await getCurrentUser()
  const bookmarks = user ? await fetchBookmarks() : []

  return (
    <AppShell>
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/92 px-4 py-3 backdrop-blur-md sm:px-5">
        <h1 className="display-title text-[1.25rem] leading-snug">المحفوظات</h1>
        <p className="mt-0.5 text-[12px] text-ink-muted">قائمة خاصة بك وحدك.</p>
      </div>

      {bookmarks.length === 0 ? (
        <EmptyState
          art="bookmark"
          title="لا توجد تدوينات محفوظة"
          description="اضغط على أيقونة الحفظ في أي تدوينة لتجدها هنا لاحقاً."
          action={
            <Link href="/" className="btn-ghost">
              تصفّح الخلاصة
            </Link>
          }
        />
      ) : (
        <div className="divide-y divide-line border-b border-line">
          {bookmarks.map((post) => (
            <PostCard key={post.id} post={post} viewerId={user?.id ?? null} />
          ))}
        </div>
      )}
    </AppShell>
  )
}
