'use client'

import { ArrowUp } from 'lucide-react'

interface NewPostsPillProps {
  count: number
  onClick: () => void
}

/** شريط «تدوينات جديدة» يظهر أعلى الخلاصة عند وصول تدوينات من حسابات متابَعة. */
export function NewPostsPill({ count, onClick }: NewPostsPillProps) {
  if (count <= 0) return null

  return (
    <div className="pointer-events-none sticky top-2 z-20 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-canvas/95 px-3.5 py-1.5 text-[12px] font-medium text-accent-text shadow-lg backdrop-blur-md transition hover:bg-surface-raised animate-pop-in ease-spring"
      >
        <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
        {count === 1 ? 'تدوينة جديدة' : `${count} تدوينات جديدة`}
      </button>
    </div>
  )
}
