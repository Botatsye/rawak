import type { Metadata } from 'next'

import { AppShell } from '@/components/layout/AppShell'
import { NotificationsList } from '@/components/notifications/NotificationsList'
import { fetchNotifications } from '@/lib/data/social'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'الإشعارات',
  description: 'تفاعلاتك مع تدويناتك ورودك في المنصة.',
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const { filter } = await searchParams
  const selected = filter === 'replies_mentions' ? 'replies_mentions' : 'all'

  const items = await fetchNotifications(selected, 60)

  return (
    <AppShell>
      <div className="sticky top-0 z-10 border-b border-line bg-canvas/92 px-4 py-3 backdrop-blur-md sm:px-5">
        <h1 className="text-[17px] font-semibold text-ink">الإشعارات</h1>
      </div>

      <NotificationsList initialItems={items} />
    </AppShell>
  )
}
