'use client'

import Image from 'next/image'
import { useState } from 'react'

import { cn, initialsOf } from '@/lib/utils'

/** هل الأصل مستضاف على Supabase Storage؟ */
export function isSupabaseAsset(src: string | null | undefined): boolean {
  if (!src) return false
  return src.includes('supabase.co') || src.includes('supabase.in')
}

interface AvatarProps {
  src?: string | null
  name: string
  size?: number
  className?: string
}

/**
 * صورة رمزية دائرية مع بديل نصي (الأحرف الأولى) عند غياب الصورة.
 * لا تحمل أي شارة توثيق: البادج يعيش بجانب الاسم، فلا يُقصّ بسبب overflow-hidden.
 */
export function Avatar({ src, name, size = 44, className }: AvatarProps) {
  const [failed, setFailed] = useState(false)
  const showImage = Boolean(src) && !failed
  const dimension = { width: size, height: size }

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-raised',
        className,
      )}
      style={dimension}
    >
      {showImage && src ? (
        isSupabaseAsset(src) ? (
          <Image
            src={src}
            alt={name}
            width={size}
            height={size}
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name}
            width={size}
            height={size}
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        )
      ) : (
        <span
          className="select-none font-semibold tracking-tight text-accent"
          style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}
          aria-hidden
        >
          {initialsOf(name)}
        </span>
      )}
    </span>
  )
}
