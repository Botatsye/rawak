'use client'

import { useEffect, useRef } from 'react'

/**
 * شريط تقدّم القراءة: 2px في أعلى الشاشة، يتمدّد من اليمين إلى اليسار.
 * يعتمد على transform فقط (scaleX) ضمن requestAnimationFrame.
 */
export function ReadingProgress() {
  const barRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const bar = barRef.current
    if (!bar) return

    let frame = 0

    const update = () => {
      frame = 0
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const progress = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0
      bar.style.transform = `scaleX(${progress.toFixed(4)})`
    }

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] overflow-hidden"
    >
      <span
        ref={barRef}
        className="block h-full w-full origin-right bg-[linear-gradient(to_left,rgb(var(--accent-primary)),rgb(var(--accent-secondary)))]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  )
}
