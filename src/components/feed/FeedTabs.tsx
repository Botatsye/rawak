'use client'

import { useRouter, useSearchParams } from 'next/navigation'

import { useSlidingPill } from '@/components/ui/useSlidingPill'
import { cn } from '@/lib/utils'

export type FeedMode = 'for_you' | 'following' | 'suggested'

interface FeedTabsProps {
  mode: FeedMode
  /** عدد حسابات يتابعها المستخدم (لإظهار تلميح في تبويب «أتابعهم») */
  followingCount?: number
}

/** تبويبات الخلاصة: شريط سفلي ينزلق بمرونة من تبويب إلى آخر */
export function FeedTabs({ mode, followingCount = 0 }: FeedTabsProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { containerRef, box } = useSlidingPill(mode)

  const switchTo = (next: FeedMode) => {
    if (next === mode) return
    const params = new URLSearchParams(searchParams.toString())
    if (next === 'for_you') {
      params.delete('tab')
    } else {
      params.set('tab', next)
    }
    const query = params.toString()
    // التنقل يتم عند وصول رد الخادم؛ إذا تأخّر الرد يبقى التبويب الحالي ظاهراً
    // حتى يجهز الجديد، بدل ترك الزر بلا أثر أو إعادة تحميل الصفحة كلها.
    router.push(query ? `/?${query}` : '/')
  }

  const tabClass = (active: boolean) =>
    cn(
      'relative min-h-11 px-4 py-3 text-[14px] font-medium transition-colors duration-180 active:text-ink',
      active
        ? 'bg-accent/10 text-ink shadow-[inset_0_0_0_1px_rgba(158,51,64,0.22)]'
        : 'text-ink-muted hover:text-ink-soft',
    )

  return (
    <div className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur-md">
      <div ref={containerRef} className="relative flex items-stretch gap-1 px-2">
        {box ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[transform,width] duration-520 ease-spring motion-reduce:transition-none"
            style={{ transform: `translateX(${box.left}px)`, width: box.width }}
          >
            <span className="mx-auto block h-full w-[62%] rounded-full bg-accent" />
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => switchTo('for_you')}
          aria-current={mode === 'for_you' ? 'page' : undefined}
          data-pill-active={mode === 'for_you' ? 'true' : undefined}
          className={tabClass(mode === 'for_you')}
        >
          لك
        </button>
        <button
          type="button"
          onClick={() => switchTo('following')}
          aria-current={mode === 'following' ? 'page' : undefined}
          data-pill-active={mode === 'following' ? 'true' : undefined}
          className={tabClass(mode === 'following')}
        >
          أتابعهم
          {followingCount > 0 ? (
            <span className="ms-1.5 font-mono text-[11px] tabular-nums text-ink-faint">
              {followingCount}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => switchTo('suggested')}
          aria-current={mode === 'suggested' ? 'page' : undefined}
          data-pill-active={mode === 'suggested' ? 'true' : undefined}
          className={tabClass(mode === 'suggested')}
        >
          مقترح لك
        </button>
      </div>
    </div>
  )
}
