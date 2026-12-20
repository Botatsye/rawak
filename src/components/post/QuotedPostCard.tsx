'use client'

import { useRouter } from 'next/navigation'

import { Avatar } from '@/components/ui/Avatar'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import type { QuotedPostView } from '@/lib/database.types'
import { publicMediaUrl } from '@/lib/storage'
import { formatRelativeTime } from '@/lib/utils'

interface QuotedPostCardProps {
  quoted?: QuotedPostView | null
  /** هل حُذفت التدوينة الأصلية أو أُخفيت؟ */
  missing?: boolean
  /** معاينة غير قابلة للنقر (داخل المحرّر) */
  preview?: boolean
}

/**
 * بطاقة التدوينة المقتبَسة.
 * تستخدم onClick مع role="link" بدل <a> متداخل، فلا يتعارض مع روابط الخارج.
 */
export function QuotedPostCard({ quoted, missing = false, preview = false }: QuotedPostCardProps) {
  const router = useRouter()

  if (missing || !quoted) {
    return (
      <div className="mt-2.5 rounded-editorial border border-line bg-surface px-3.5 py-3 text-[13px] text-ink-muted">
        هذه التدوينة غير متاحة أو تم حذفها.
      </div>
    )
  }

  const thumbnail = quoted.media_paths.length > 0 ? publicMediaUrl(quoted.media_paths[0]) : null
  const open = () => router.push(`/post/${quoted.id}`)

  return (
    <div
      {...(preview
        ? { 'aria-label': `معاينة اقتباس من ${quoted.author.full_name}` }
        : {
            role: 'link',
            tabIndex: 0,
            'aria-label': `التدوينة المقتبَسة من ${quoted.author.full_name}`,
            onClick: (event: React.MouseEvent) => {
              event.stopPropagation()
              open()
            },
            onKeyDown: (event: React.KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                event.stopPropagation()
                open()
              }
            },
          })}
      className={`mt-2.5 overflow-hidden rounded-editorial border border-line bg-surface-raised transition-colors duration-180 ${
        preview
          ? ''
          : 'cursor-pointer hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2'
      }`}
    >
      <span aria-hidden="true" className="block h-px w-full bg-line-strong/60" />
      <div className="px-3.5 py-3">
        <div className="flex items-center gap-2">
          <Avatar
            src={publicMediaUrl(quoted.author.avatar_path, 'avatars')}
            name={quoted.author.full_name}
            size={22}
          />
          <span className="truncate text-[13px] font-semibold text-ink">{quoted.author.full_name}</span>
          {quoted.author.is_verified ? <VerifiedBadge size="sm" /> : null}
          <span className="truncate text-[12px] text-ink-muted" dir="ltr">
            @{quoted.author.username}
          </span>
          <span className="text-ink-faint" aria-hidden>
            ·
          </span>
          <time
            dateTime={quoted.created_at}
            className="whitespace-nowrap text-[12px] text-ink-muted"
            suppressHydrationWarning
          >
            {formatRelativeTime(quoted.created_at)}
          </time>
        </div>

        {quoted.body ? (
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-[1.85] text-ink-soft line-clamp-4">
            {quoted.body}
          </p>
        ) : null}

        {thumbnail ? (
          <span className="mt-2 block overflow-hidden rounded-editorial border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbnail}
              alt="صورة التدوينة المقتبَسة"
              className="h-24 w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          </span>
        ) : null}
      </div>
    </div>
  )
}
