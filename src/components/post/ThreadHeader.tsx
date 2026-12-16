'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { cn } from '@/lib/utils'

/** رأس صفحة التدوينة: حدّ سفلي يتلاشى بنعومة مع التمرير */
export function ThreadHeader() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div
      className={cn(
        'sticky top-0 z-20 border-b px-4 py-3 transition-[background-color,border-color,backdrop-filter] duration-320 sm:px-5',
        scrolled
          ? 'border-line bg-canvas/90 backdrop-blur-md'
          : 'border-transparent bg-canvas/60',
      )}
    >
      <Link
        href="/"
        className="group inline-flex items-center gap-1 text-[12px] text-ink-muted transition-colors duration-180 hover:text-amber"
      >
        <ArrowRight
          className="h-3.5 w-3.5 transition-transform duration-320 ease-spring group-hover:-translate-x-1"
          strokeWidth={1.75}
        />
        العودة إلى الخلاصة
      </Link>
    </div>
  )
}
