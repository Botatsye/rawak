'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, Compass, Home, MessageSquare, PenSquare, User } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { Wordmark } from '@/components/ui/BrandMark'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { useSlidingPill } from '@/components/ui/useSlidingPill'
import { useCompose } from '@/components/layout/ComposeProvider'
import { useSession } from '@/components/layout/SessionProvider'
import { publicMediaUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'

const ITEMS = [
  { href: '/', label: 'الرئيسية', icon: Home },
  { href: '/explore', label: 'استكشف', icon: Compass },
  { href: '/notifications', label: 'الإشعارات', icon: Bell, badge: 'notifications' as const },
  { href: '/messages', label: 'الرسائل', icon: MessageSquare, badge: 'messages' as const },
]

/** شريط التنقل السفلي في واجهة الموبايل */
export function MobileNav() {
  const pathname = usePathname()
  const { user, unreadNotifications, unreadMessages } = useSession()

  const profileHref = user ? `/profile/${user.username}` : '/profile'

  const items = [...ITEMS, { href: profileHref, label: 'حسابي', icon: User }]

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/'
    if (href.startsWith('/profile')) return pathname.startsWith('/profile')
    return pathname.startsWith(href)
  }

  const activeHref = items.find((item) => isActive(item.href))?.href ?? 'none'
  const { containerRef, box } = useSlidingPill(activeHref)

  return (
    <nav
      aria-label="التنقل السفلي"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div ref={containerRef} className="relative">
        {box ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 transition-[transform,width] duration-520 ease-spring motion-reduce:transition-none"
            style={{ transform: `translateX(${box.left}px)`, width: box.width, height: 2 }}
          >
            <span className="mx-auto block h-[2px] w-9 rounded-full bg-accent" />
          </span>
        ) : null}

        <ul className="flex items-stretch justify-around">
          {items.map((item) => {
            const active = isActive(item.href)
            const count =
              item.badge === 'notifications'
                ? unreadNotifications
                : item.badge === 'messages'
                  ? unreadMessages
                  : 0

            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  data-pill-active={active ? 'true' : undefined}
                  className={cn(
                    'flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 transition',
                    active ? 'bg-accent/10' : 'active:bg-surface/70',
                  )}
                >
                  <span className="relative">
                    <item.icon
                      key={`${item.href}-${active}`}
                      className={cn(
                        'h-[19px] w-[19px] transition-colors duration-180',
                        active ? 'animate-icon-pop text-amber' : 'text-ink-muted',
                      )}
                      strokeWidth={1.6}
                    />
                    {count > 0 ? (
                      <span className="absolute -end-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-semibold tabular-nums text-[rgb(var(--text-on-accent))] ring-2 ring-surface">
                        {count > 99 ? '99+' : count}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      'text-[11px] transition-colors duration-180',
                      active ? 'text-ink' : 'text-ink-muted',
                    )}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}

/** الشريط العلوي المختصر في واجهة الموبايل */
export function MobileTopBar() {
  const { user } = useSession()

  return (
    <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-canvas/95 px-4 py-2.5 backdrop-blur-md md:hidden">
      <Link href="/" aria-label="رَواق — الصفحة الرئيسية">
        <Wordmark size={26} />
      </Link>

      <div className="flex items-center gap-2">
        <ThemeToggle className="px-2" />
        <Link
          href={user ? `/profile/${user.username}` : '/login'}
          aria-label={user ? 'حسابي' : 'تسجيل الدخول'}
          className="rounded-full ring-1 ring-line transition duration-180 ease-spring hover:ring-line-strong active:scale-95"
        >
          <Avatar
            src={user ? publicMediaUrl(user.avatarPath, 'avatars') : null}
            name={user?.fullName ?? 'زائر'}
            size={28}
          />
        </Link>
      </div>
    </div>
  )
}

/** زر «تدوينة جديدة» العائم في واجهة الموبايل */
export function MobileComposeFab() {
  const { isSignedIn } = useSession()
  const { openCompose } = useCompose()

  if (!isSignedIn) return null

  return (
    <button
      type="button"
      onClick={openCompose}
      aria-label="تدوينة جديدة"
      className="fixed bottom-20 end-4 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-accent/50 bg-accent text-[rgb(var(--text-on-accent))] shadow-[inset_0_1px_0_var(--bevel-top),0_10px_24px_-14px_rgba(0,0,0,0.7)] transition duration-180 ease-spring hover:bg-accent-hover active:scale-95 md:hidden"
    >
      <PenSquare className="h-5 w-5" strokeWidth={1.75} />
    </button>
  )
}
