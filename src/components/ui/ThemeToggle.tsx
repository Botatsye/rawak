'use client'

import { Moon, Sun } from 'lucide-react'

import { cn } from '@/lib/utils'

export type ThemeMode = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'rawaq-theme'

/**
 * تبديل السمة (ليل كحلي / نهار صافٍ).
 * يحفظ الاختيار في localStorage ويغيّر صنف html فوراً.
 * الأيقونة تُبدَّل عبر CSS وحده، فلا فرق بين الخادم والمتصفح (بلا hydration warning).
 */
export function ThemeToggle({
  withLabel = false,
  className,
}: {
  withLabel?: boolean
  className?: string
}) {
  const toggle = () => {
    const root = document.documentElement
    const next: ThemeMode = root.classList.contains('light') ? 'dark' : 'light'

    root.classList.toggle('light', next === 'light')
    root.style.colorScheme = next

    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', next === 'light' ? '#F4EFE6' : '#0D0B0C')

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // التخزين محجوب: يبقى التبديل صالحاً لهذه الجلسة فقط
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="تبديل السمة بين الليلي والنهاري"
      title="تبديل السمة"
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-editorial border px-2.5 py-1.5',
        'border-line text-[12px] text-ink-muted transition duration-180 ease-spring',
        'hover:border-line-strong hover:bg-surface hover:text-amber active:scale-[0.97]',
        className,
      )}
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        <Moon className="theme-icon-dark h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        <Sun className="theme-icon-light h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </span>
      {withLabel ? <span className="hidden lg:inline">تبديل السمة</span> : null}
    </button>
  )
}
