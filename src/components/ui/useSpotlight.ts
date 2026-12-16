'use client'

import { useEffect, useRef } from 'react'

/**
 * يمرّر موضع المؤشر إلى متغيّري CSS (--mx، --my) عبر requestAnimationFrame.
 * يعمل على الأجهزة التي تملك مؤشراً حقيقياً فقط، ويتوقف عند تقليل الحركة.
 */
export function useSpotlight<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (typeof window === 'undefined') return

    const hoverable = window.matchMedia('(hover: hover)').matches
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!hoverable || reduced) return

    let frame = 0
    let nextX = 0
    let nextY = 0

    const apply = () => {
      frame = 0
      node.style.setProperty('--mx', `${nextX}px`)
      node.style.setProperty('--my', `${nextY}px`)
    }

    const onMove = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect()
      nextX = event.clientX - rect.left
      nextY = event.clientY - rect.top
      if (!frame) frame = requestAnimationFrame(apply)
    }

    const onLeave = () => {
      if (frame) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    }

    node.addEventListener('pointermove', onMove, { passive: true })
    node.addEventListener('pointerleave', onLeave, { passive: true })

    return () => {
      node.removeEventListener('pointermove', onMove)
      node.removeEventListener('pointerleave', onLeave)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return ref
}
