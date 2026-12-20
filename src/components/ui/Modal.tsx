'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

import { cn } from '@/lib/utils'

interface ModalProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** منع الإغلاق بالنقر خارج النافذة (للحوارات التأكيدية) */
  dismissable?: boolean
  /** إخفاء زر الإغلاق (للنوافذ الإلزامية) */
  hideClose?: boolean
}

/**
 * نافذة تنبثق من مركز الشاشة بحركة نابضة، وترتفع كصفيحة من الأسفل على الموبايل.
 * تُغلق بمفتاح Escape، وتحبس التركيز، وتمنع تمرير الصفحة خلفها.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissable = true,
  hideClose = false,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  // البوابة تُفتح بعد التركيب فقط: document غير موجود على الخادم
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return

    const previouslyFocused = document.activeElement as HTMLElement | null

    const getFocusable = () => {
      const panel = panelRef.current
      if (!panel) return [] as HTMLElement[]
      return Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          !element.hasAttribute('disabled') &&
          element.getAttribute('aria-hidden') !== 'true' &&
          element.getClientRects().length > 0,
      )
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (dismissable && !hideClose) {
          event.stopPropagation()
          onClose()
        }
        return
      }

      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return

      const focusable = getFocusable()
      if (focusable.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }

      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      const activeElement = document.activeElement as HTMLElement | null

      if (event.shiftKey) {
        if (!activeElement || activeElement === first || !panel.contains(activeElement)) {
          event.preventDefault()
          last.focus()
        }
      } else if (!activeElement || activeElement === last || !panel.contains(activeElement)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.setTimeout(() => {
      const focusable = getFocusable()
      const target = focusable[0] ?? panelRef.current
      target?.focus()
    }, 40)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      window.clearTimeout(focusTimer)
      if (
        previouslyFocused &&
        previouslyFocused.isConnected &&
        typeof previouslyFocused.focus === 'function'
      ) {
        previouslyFocused.focus()
      }
    }
  }, [open, onClose, dismissable, hideClose])

  if (!open || !mounted) return null

  const widths = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }

  // تُرسم النافذة في نهاية الصفحة حتى لا يحبسها سياق تراكب البطاقة الحاوية
  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center overflow-y-auto bg-[var(--bg-scrim)] p-0 backdrop-blur-[3px] animate-fade-in sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (dismissable && event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'surface-lift relative w-full origin-bottom rounded-t-2xl shadow-2xl animate-slide-up motion-reduce:animate-none sm:origin-center sm:rounded-editorial sm:animate-scale-in',
          widths[size],
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-l from-transparent via-amber/40 to-transparent"
        />

        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {title ? (
              <h2 className="display-title text-[1.15rem] leading-snug">{title}</h2>
            ) : null}
            {description ? (
              <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{description}</p>
            ) : null}
          </div>
          {hideClose ? null : (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="-me-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-editorial text-ink-faint transition duration-180 ease-spring hover:rotate-90 hover:bg-surface-hover hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
