'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface FloatingMenuProps {
  open: boolean
  anchorRef: React.RefObject<HTMLElement | null>
  onClose: () => void
  width?: number
  label?: string
  children: React.ReactNode
}

/**
 * قائمة عائمة تُرسم في body عبر Portal، فلا تقصّها البطاقات أو overflow-hidden.
 * تُحاذي حدّها بحافة الزر وتُقيَّد داخل نافذة العرض بهامش 8px في RTL وLTR.
 */
export function FloatingMenu({ open, anchorRef, onClose, width = 208, label, children }: FloatingMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  // البوابة تُفتح بعد التركيب فقط: document غير موجود على الخادم
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    const place = () => {
      const anchor = anchorRef.current
      const panel = panelRef.current
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const height = panel?.offsetHeight ?? 96
      const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8)
      const above = rect.top - height - 8
      const top = above >= 8 ? above : Math.min(rect.bottom + 8, window.innerHeight - height - 8)
      setPosition({ top, left })
    }
    place()
    const frame = requestAnimationFrame(place)
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onClose, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onClose, true)
    }
  }, [open, anchorRef, width, onClose])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return
      onClose()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      const items = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
      )
      if (items.length === 0) return
      event.preventDefault()
      const currentIndex = items.indexOf(document.activeElement as HTMLElement)
      let nextIndex: number
      if (currentIndex === -1) {
        nextIndex = event.key === 'ArrowDown' ? 0 : items.length - 1
      } else if (event.key === 'ArrowDown') {
        nextIndex = (currentIndex + 1) % items.length
      } else {
        nextIndex = (currentIndex - 1 + items.length) % items.length
      }
      items[nextIndex]?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose, anchorRef])

  if (!open || !mounted) return null

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-label={label}
      style={{
        position: 'fixed',
        top: position?.top ?? -9999,
        left: position?.left ?? 8,
        width,
        visibility: position ? 'visible' : 'hidden',
      }}
      className="surface-lift z-[140] overflow-hidden rounded-editorial py-1 shadow-xl animate-pop-in motion-reduce:animate-none"
    >
      {children}
    </div>,
    document.body,
  )
}
