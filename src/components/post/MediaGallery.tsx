'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'

import { cn } from '@/lib/utils'

const Lightbox = dynamic(
  () => import('@/components/post/Lightbox').then((module) => module.Lightbox),
  { ssr: false },
)

interface MediaGalleryProps {
  images: string[]
  alt?: string
  className?: string
  /** تحميل الصورة الأولى بأولوية عالية (لصورة التدوينة الرئيسية فوق الطية) */
  priority?: boolean
}

/**
 * معرض وسائط متكيّف:
 * صورة واحدة بإطار كامل، صورتان جنباً إلى جنب، ثلاث بتخطيط تحريري، أربع شبكة 2×2.
 */
export function MediaGallery({
  images,
  alt = 'صورة مرفقة بالتدوينة',
  className,
  priority = false,
}: MediaGalleryProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  if (images.length === 0) return null

  const openLightbox = (index: number) => {
    setActiveIndex(index)
    setLightboxOpen(true)
  }

  const renderImage = (src: string, index: number, extraClass?: string) => {
    const isPriority = priority && index === 0
    return (
      <button
        type="button"
        onClick={() => openLightbox(index)}
        aria-label={`عرض الصورة ${index + 1} من ${images.length}`}
        className={cn(
          'group relative block overflow-hidden rounded-editorial border border-line bg-surface',
          extraClass,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={`${alt} — صورة ${index + 1}`}
          loading={isPriority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={isPriority ? 'high' : undefined}
          className="h-full w-full object-cover transition duration-180 group-hover:opacity-90"
          onError={(event) => {
            const target = event.currentTarget
            target.style.visibility = 'hidden'
            const parent = target.parentElement
            if (parent && !parent.querySelector('[data-fallback]')) {
              const fallback = document.createElement('span')
              fallback.setAttribute('data-fallback', 'true')
              fallback.className =
                'absolute inset-0 flex items-center justify-center text-[12px] text-ink-faint'
              fallback.textContent = 'تعذّر تحميل الصورة'
              parent.appendChild(fallback)
            }
          }}
        />
      </button>
    )
  }

  const gridClass =
    images.length === 1
      ? 'grid-cols-1'
      : images.length === 2
        ? 'grid-cols-2'
        : images.length === 3
          ? 'grid-cols-4 grid-rows-2'
          : 'grid-cols-2'

  return (
    <div className={className}>
      <div className={cn('grid gap-1.5', gridClass)}>
        {images.map((src, index) => {
          if (images.length === 1) {
            return renderImage(src, index, 'aspect-[4/3] max-h-[520px] w-full')
          }
          if (images.length === 3) {
            if (index === 0) {
              return renderImage(src, index, 'col-span-2 row-span-2 aspect-[4/3] max-h-[420px]')
            }
            return renderImage(src, index, 'aspect-[16/9]')
          }
          return renderImage(src, index, 'aspect-square')
        })}
      </div>

      {lightboxOpen ? (
        <Lightbox
          images={images}
          initialIndex={activeIndex}
          open
          onClose={() => setLightboxOpen(false)}
          alt={alt}
        />
      ) : null}
    </div>
  )
}
