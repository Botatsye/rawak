'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LightboxProps {
  images: string[]
  initialIndex: number
  open: boolean
  onClose: () => void
  /** وصف بديل للصورة */
  alt?: string
}

/**
 * العارض المكبّر: تنقّل بالأسهم مع انزلاق متوافق مع RTL،
 * عدّاد صور بنمط أرقام ثابتة، وإغلاق بمفتاح Esc.
 */
export function Lightbox({ images, initialIndex, open, onClose, alt = 'صورة التدوينة' }: LightboxProps) {
  const [index, setIndex] = useState(initialIndex)
  const [direction, setDirection] = useState<1 | -1>(1)

  useEffect(() => {
    if (open) {
      setIndex(initialIndex)
      setDirection(1)
    }
  }, [open, initialIndex])

  const go = useCallback(
    (step: 1 | -1) => {
      setDirection(step)
      setIndex((current) => {
        const next = current + step
        if (next < 0) return images.length - 1
        if (next >= images.length) return 0
        return next
      })
    },
    [images.length],
  )

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
      // في الواجهة العربية: السهم الأيسر يتقدّم للأمام
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        go(1)
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        go(-1)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose, go])

  if (!open || images.length === 0) return null

  return (
    <div
      className="fixed inset-0 z-[130] flex flex-col bg-black/95 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="عارض الصور"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <span className="font-mono text-[13px] tabular-nums text-ink-muted">
          {index + 1} / {images.length}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق العارض"
          className="flex h-9 w-9 items-center justify-center rounded-editorial text-ink-soft transition duration-180 ease-spring hover:rotate-90 hover:bg-white/10 hover:text-ink"
        >
          <X className="h-5 w-5" strokeWidth={1.75} />
        </button>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pb-4">
        {images.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="الصورة السابقة"
              className="absolute start-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/40 text-ink-soft transition duration-180 ease-spring hover:scale-105 hover:bg-black/70 hover:text-ink active:scale-95 md:start-6"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="الصورة التالية"
              className="absolute end-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/40 text-ink-soft transition duration-180 ease-spring hover:scale-105 hover:bg-black/70 hover:text-ink active:scale-95 md:end-6"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </>
        ) : null}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={`${index}-${direction}`}
          src={images[index]}
          alt={alt}
          loading="eager"
          decoding="async"
          className={cn(
            'max-h-full max-w-full object-contain motion-reduce:animate-none',
            direction === 1 ? 'animate-enter-left' : 'animate-enter-right',
          )}
          onError={(event) => {
            const target = event.currentTarget
            target.style.display = 'none'
          }}
        />
      </div>
    </div>
  )
}
