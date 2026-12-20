import type { Gender } from '@/lib/database.types'
import { cn } from '@/lib/utils'

/**
 * شارة الجنس الهادئة بجانب الاسم.
 * رمز هندسي بسيط بلا تفاصيل، مع نص مختصر عند الحاجة.
 */
export function GenderBadge({
  gender,
  size = 'sm',
  withLabel = false,
  className,
}: {
  gender: Gender | null | undefined
  size?: 'sm' | 'md'
  withLabel?: boolean
  className?: string
}) {
  if (gender !== 'male' && gender !== 'female') return null

  const isMale = gender === 'male'
  const label = isMale ? 'ذكر' : 'أنثى'

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1 rounded-full border border-line bg-surface/70 text-ink-muted',
        size === 'sm' ? 'h-[17px] px-1.5 text-[10px]' : 'h-[20px] px-2 text-[11px]',
        className,
      )}
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3'}
      >
        {isMale ? (
          <>
            <circle cx="6" cy="10" r="3.2" />
            <path d="M8.4 7.6 13 3M13 3h-3M13 3v3" />
          </>
        ) : (
          <>
            <circle cx="8" cy="6" r="3.2" />
            <path d="M8 9.2V14M5.8 12h4.4" />
          </>
        )}
      </svg>
      {withLabel ? <span>{label}</span> : null}
    </span>
  )
}
