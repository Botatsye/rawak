import type { Metadata } from 'next'

import { AppShell } from '@/components/layout/AppShell'
import { AdminPanel } from '@/components/admin/AdminPanel'
import { requireStaffPage } from '@/lib/actions/guards'
import {
  fetchAdminLogs,
  fetchAdminReports,
  fetchAdminStats,
  fetchAdminUsers,
} from '@/lib/data/admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'لوحة الإشراف',
  robots: { index: false, follow: false },
}

const TABS = ['reports', 'users', 'logs'] as const
type AdminTab = (typeof TABS)[number]

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; uq?: string; status?: string }>
}) {
  const viewer = await requireStaffPage()
  const { tab, uq, status } = await searchParams
  const activeTab: AdminTab = TABS.includes(tab as AdminTab) ? (tab as AdminTab) : 'reports'
  const reportStatus = status === 'all' ? 'all' : 'open'

  const [stats, reports, users, logs] = await Promise.all([
    fetchAdminStats(),
    activeTab === 'reports' ? fetchAdminReports(reportStatus) : Promise.resolve([]),
    activeTab === 'users' ? fetchAdminUsers(uq ?? '') : Promise.resolve([]),
    activeTab === 'logs' ? fetchAdminLogs() : Promise.resolve([]),
  ])

  return (
    <AppShell>
      <AdminPanel
        activeTab={activeTab}
        reportStatus={reportStatus}
        userQuery={uq ?? ''}
        stats={stats}
        reports={reports}
        users={users}
        logs={logs}
        viewerRole={viewer.role}
        viewerId={viewer.userId}
      />
    </AppShell>
  )
}
