import { Suspense } from 'react'

import { DiscoveryRail } from '@/components/layout/DiscoveryRail'
import { MobileComposeFab, MobileNav, MobileTopBar } from '@/components/layout/MobileNav'
import { RealtimeBadges } from '@/components/layout/RealtimeBadges'
import { SidebarNav } from '@/components/layout/SidebarNav'
import { SuspensionBanner } from '@/components/layout/SuspensionBanner'

/** هيكل عمود الاستكشاف أثناء انتظار بياناته: نفس الأبعاد لتفادي قفز التخطيط */
function DiscoveryRailFallback() {
  return (
    <aside
      aria-hidden="true"
      className="sticky top-0 hidden h-screen w-[300px] shrink-0 border-s border-line px-4 py-5 lg:block"
    >
      <div className="shimmer-sweep h-10 w-full rounded-editorial bg-surface-raised" />
      <div className="mt-6 space-y-2.5">
        <div className="shimmer-sweep h-3.5 w-28 rounded-[3px] bg-surface-raised" />
        <div className="shimmer-sweep h-8 w-full rounded-editorial bg-surface-raised" />
        <div className="shimmer-sweep h-8 w-full rounded-editorial bg-surface-raised" />
        <div className="shimmer-sweep h-8 w-full rounded-editorial bg-surface-raised" />
      </div>
      <div className="mt-6 space-y-2.5">
        <div className="shimmer-sweep h-3.5 w-36 rounded-[3px] bg-surface-raised" />
        <div className="shimmer-sweep h-11 w-full rounded-editorial bg-surface-raised" />
        <div className="shimmer-sweep h-11 w-full rounded-editorial bg-surface-raised" />
      </div>
    </aside>
  )
}

/**
 * هيكل رَواق: ثلاثة أعمدة على الشاشات العريضة،
 * شريط أيقونات على الأجهزة اللوحية، وشريط سفلي على الموبايل.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-shell justify-center">
      <SidebarNav />

      <main className="min-h-dvh w-full min-w-0 flex-1 border-e border-line bg-surface/60 pb-[calc(6rem_+_env(safe-area-inset-bottom))] md:pb-0">
        <MobileTopBar />
        <SuspensionBanner />
        {children}
      </main>

      <Suspense fallback={<DiscoveryRailFallback />}>
        <DiscoveryRail />
      </Suspense>

      <MobileNav />
      <MobileComposeFab />
      <RealtimeBadges />
    </div>
  )
}
