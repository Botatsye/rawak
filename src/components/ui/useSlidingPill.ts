'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export interface PillBox {
  top: number
  left: number
  width: number
  height: number
}

/**
 * يقيس موضع العنصر النشط داخل حاوية ليزحف المؤشر المنزلق إليه بحركة نابضة.
 * القياس يتم عند التبديل وعند تغيّر المقاس فقط (ResizeObserver)، لا في كل إطار.
 */
export function useSlidingPill(activeKey: string) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [box, setBox] = useState<PillBox | null>(null)

  const measure = useCallback(() => {
    const container = containerRef.current
    if (!container) return
    const active = container.querySelector<HTMLElement>('[data-pill-active="true"]')
    if (!active) {
      setBox(null)
      return
    }
    setBox({
      top: active.offsetTop,
      left: active.offsetLeft,
      width: active.offsetWidth,
      height: active.offsetHeight,
    })
  }, [])

  useLayoutEffect(() => {
    measure()
  }, [activeKey, measure])

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return

    const observer = new ResizeObserver(() => measure())
    observer.observe(container)

    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [measure])

  return { containerRef, box }
}
