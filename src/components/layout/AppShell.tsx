import { DiscoveryRail } from '@/components/layout/DiscoveryRail'
import { MobileComposeFab, MobileNav, MobileTopBar } from '@/components/layout/MobileNav'
import { RealtimeBadges } from '@/components/layout/RealtimeBadges'
import { SidebarNav } from '@/components/layout/SidebarNav'

/**
 * هيكل رَواق: ثلاثة أعمدة على الشاشات العريضة،
 * شريط أيقونات على الأجهزة اللوحية، وشريط سفلي على الموبايل.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-shell justify-center">
      <SidebarNav />

      <main className="min-h-screen w-full min-w-0 flex-1 border-e border-line bg-surface/60 pb-24 md:pb-0">
        <MobileTopBar />
        {children}
      </main>

      <DiscoveryRail />

      <MobileNav />
      <MobileComposeFab />
      <RealtimeBadges />
    </div>
  )
}
