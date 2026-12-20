'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Bell,
  Bookmark,
  Compass,
  Home,
  LogOut,
  MessageSquare,
  PenSquare,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { Wordmark } from '@/components/ui/BrandMark'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { useSlidingPill } from '@/components/ui/useSlidingPill'
import { useCompose } from '@/components/layout/ComposeProvider'
import { useSession } from '@/components/layout/SessionProvider'
import { signOutAction } from '@/lib/actions/auth'
import { publicMediaUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'

type NavItem = {
  href: string
  label: string
  icon: typeof Home
  badge?: 'notifications' | 'messages'
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'الرئيسية', icon: Home },
  { href: '/explore', label: 'استكشف', icon: Compass },
  { href: '/notifications', label: 'الإشعارات', icon: Bell, badge: 'notifications' as const },
  { href: '/messages', label: 'الرسائل', icon: MessageSquare, badge: 'messages' as const },
  { href: '/bookmarks', label: 'المحفوظات', icon: Bookmark },
  { href: '/profile', label: 'الملف الشخصي', icon: User },
  { href: '/settings', label: 'الإعدادات', icon: Settings },
]

const ADMIN_ITEM: NavItem = { href: '/admin', label: 'الإشراف', icon: ShieldCheck }

/** الشريط الجانبي الأيمن (يبدأ في واجهة RTL) */
export function SidebarNav() {
  const pathname = usePathname()
  const { user, isSignedIn, unreadNotifications, unreadMessages } = useSession()
  const { openCompose } = useCompose()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)

  // إغلاق قائمة الحساب بالنقر خارجها أو بمفتاح Escape
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuTriggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const isStaff = user?.role === 'admin' || user?.role === 'moderator'
  const items = isStaff ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/'
    if (href === '/profile') return pathname.startsWith('/profile')
    return pathname.startsWith(href)
  }

  const activeHref = items.find((item) => isActive(item.href))?.href ?? 'none'
  const { containerRef, box } = useSlidingPill(activeHref)

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="sticky top-0 hidden h-screen shrink-0 flex-col border-e border-line md:flex md:w-[72px] lg:w-[264px]"
    >
      <div className="flex flex-1 flex-col overflow-y-auto px-3 py-4 lg:px-4">
        <div className="mb-6 flex items-center justify-between gap-2 px-2 py-1">
          <Link href="/" className="flex items-center" aria-label="رَواق — الصفحة الرئيسية">
            <Wordmark size={34} className="[&>span:last-child]:hidden lg:[&>span:last-child]:inline" />
          </Link>
          <ThemeToggle />
        </div>

        {isSignedIn ? (
          <button
            type="button"
            onClick={openCompose}
            className="btn-primary sheen mb-5 w-full justify-center rounded-editorial py-2.5"
          >
            <PenSquare className="h-4 w-4" strokeWidth={1.75} />
            <span className="hidden lg:inline">تدوينة جديدة</span>
          </button>
        ) : null}

        <div ref={containerRef} className="relative">
          {/* المؤشر المنزلق: يزحف بحركة نابضة بين التبويبات */}
          {box ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 rounded-editorial border border-accent/25 bg-accent/10 shadow-[inset_0_1px_0_var(--bevel-top)] transition-[transform,width,height] duration-520 ease-spring motion-reduce:transition-none"
              style={{
                transform: `translate(${box.left}px, ${box.top}px)`,
                width: box.width,
                height: box.height,
              }}
            >
              <span className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-accent" />
            </span>
          ) : null}

          <ul className="relative flex flex-col gap-0.5">
            {items.map((item) => {
              const active = isActive(item.href)
              const count =
                item.badge === 'notifications'
                  ? unreadNotifications
                  : item.badge === 'messages'
                    ? unreadMessages
                    : 0

              const href = item.href === '/profile' && user ? `/profile/${user.username}` : item.href

              return (
                <li key={item.href}>
                  <Link
                    href={href}
                    title={item.label}
                    aria-current={active ? 'page' : undefined}
                    data-pill-active={active ? 'true' : undefined}
                    className={cn(
                      'group relative flex min-h-11 items-center gap-3 rounded-editorial px-2.5 py-2.5 text-[14px] transition-colors duration-180',
                      active ? 'text-ink' : 'text-ink-muted hover:text-ink',
                    )}
                  >
                    <span className="relative shrink-0">
                      <item.icon
                        key={`${item.href}-${active}`}
                        className={cn(
                          'h-[18px] w-[18px] transition-colors duration-180',
                          active && 'animate-icon-pop text-amber',
                        )}
                        strokeWidth={1.6}
                      />
                      {count > 0 ? (
                        <span className="absolute -end-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-semibold tabular-nums text-[rgb(var(--text-on-accent))] ring-2 ring-surface">
                          {count > 99 ? '99+' : count}
                        </span>
                      ) : null}
                    </span>
                    <span className="hidden truncate lg:inline">{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      {/* بطاقة المستخدم */}
      {isSignedIn && user ? (
        <div ref={menuRef} className="relative border-t border-line p-3 lg:p-4">
          {menuOpen ? (
            <div
              role="menu"
              aria-label="قائمة الحساب"
              className="surface-lift absolute inset-x-3 bottom-full mb-2 origin-bottom overflow-hidden rounded-editorial py-1 shadow-xl animate-pop-in lg:inset-x-4"
            >
              <Link
                href={`/profile/${user.username}`}
                role="menuitem"
                className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink"
                onClick={() => setMenuOpen(false)}
              >
                <User className="h-4 w-4" strokeWidth={1.75} />
                الملف الشخصي
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  role="menuitem"
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] text-crimson transition hover:bg-crimson/10"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.75} />
                  تسجيل الخروج
                </button>
              </form>
            </div>
          ) : null}

          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="قائمة الحساب"
            className="flex w-full items-center gap-2.5 rounded-editorial px-1.5 py-1.5 text-start transition hover:bg-surface"
          >
            <Avatar src={publicMediaUrl(user.avatarPath, 'avatars')} name={user.fullName} size={34} />
            <span className="hidden min-w-0 flex-1 lg:block">
              <span className="block truncate text-[13px] font-medium text-ink">{user.fullName}</span>
              <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                @{user.username}
              </span>
            </span>
          </button>
        </div>
      ) : (
        <div className="border-t border-line p-3 lg:p-4">
          <Link href="/login" className="btn-primary w-full justify-center">
            تسجيل الدخول
          </Link>
        </div>
      )}
    </nav>
  )
}
