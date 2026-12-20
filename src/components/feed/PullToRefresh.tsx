'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, ArrowDown } from 'lucide-react'

import { cn } from '@/lib/utils'

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void
  children: React.ReactNode
}

const THRESHOLD = 72
const MAX_PULL = 110

/** سحب للأسفل من أعلى الصفحة لتحديث الخلاصة (لمس الجوال فقط). */
export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startYRef = useRef<number | null>(null)
  const pullRef = useRef(0)
  const refreshingRef = useRef(false)

  const setPullBoth = useCallback((value: number) => {
    pullRef.current = value
    setPull(value)
  }, [])

  useEffect(() => {
    const onTouchStart = (event: TouchEvent) => {
      if (refreshingRef.current) return
      if ((document.scrollingElement?.scrollTop ?? window.scrollY) > 0) {
        startYRef.current = null
        return
      }
      startYRef.current = event.touches[0]?.clientY ?? null
    }

    const onTouchMove = (event: TouchEvent) => {
      if (startYRef.current === null || refreshingRef.current) return
      const currentY = event.touches[0]?.clientY ?? 0
      const delta = currentY - startYRef.current
      if (delta <= 0) {
        if (pullRef.current !== 0) setPullBoth(0)
        return
      }
      // مقاومة تدريجية حتى لا يتبع الإصبع الخط كاملاً
      const distance = Math.min(MAX_PULL, delta * 0.5)
      setPullBoth(distance)
    }

    const finish = async () => {
      if (startYRef.current === null) return
      startYRef.current = null
      const shouldRefresh = pullRef.current >= THRESHOLD && !refreshingRef.current
      if (!shouldRefresh) {
        setPullBoth(0)
        return
      }

      refreshingRef.current = true
      setRefreshing(true)
      setPullBoth(THRESHOLD)
      try {
        await onRefresh()
      } finally {
        refreshingRef.current = false
        setRefreshing(false)
        setPullBoth(0)
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', finish, { passive: true })
    window.addEventListener('touchcancel', finish, { passive: true })

    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', finish)
      window.removeEventListener('touchcancel', finish)
    }
  }, [onRefresh, setPullBoth])

  const active = pull > 0 || refreshing
  const ready = pull >= THRESHOLD
  const offset = refreshing ? 40 : pull

  return (
    <div className="relative">
      <div
        aria-live="polite"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 z-10 flex h-10 items-center justify-center overflow-hidden text-[12px] text-ink-muted',
          active ? 'opacity-100' : 'opacity-0',
        )}
        style={{
          opacity: active ? 1 : 0,
          transform: `translateY(${offset - 40}px)`,
          transition: active && !refreshing ? 'opacity 180ms ease' : 'transform 180ms ease, opacity 180ms ease',
        }}
      >
        <span className="inline-flex items-center gap-1.5">
          {refreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
          ) : (
            <ArrowDown
              className={cn('h-3.5 w-3.5 transition-transform', ready && 'rotate-180')}
              strokeWidth={1.75}
            />
          )}
          {refreshing ? 'جارٍ التحديث…' : ready ? 'أفلت للتحديث' : 'اسحب للتحديث'}
        </span>
      </div>
      {children}
    </div>
  )
}
