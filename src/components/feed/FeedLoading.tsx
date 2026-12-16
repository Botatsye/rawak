import { AppShell } from '@/components/layout/AppShell'
import { FeedSkeleton } from '@/components/post/PostSkeleton'

/** هيكل تحميل موحّد لصفحات القوائم (خلاصة، استكشاف، محفوظات، إشعارات) */
export function FeedLoading() {
  return (
    <AppShell>
      <FeedSkeleton count={3} />
    </AppShell>
  )
}
