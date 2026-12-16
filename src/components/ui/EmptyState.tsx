import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

export type EmptyArt = 'arch' | 'compass' | 'quill' | 'bell' | 'bookmark' | 'messages' | 'search' | 'gate'

interface EmptyStateProps {
  icon?: LucideIcon
  /** الرسم الهندسي المعماري المرافق */
  art?: EmptyArt
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}

/**
 * رسوم هندسية معمارية للحالات الفارغة.
 * خطوط فقط: أقواس، بوصلة، ريشة حبر، أعمدة — تُطفو بحركة تنفّس بطيئة.
 */
function Artwork({ art }: { art: EmptyArt }) {
  const shared = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.15,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  return (
    <svg
      viewBox="0 0 96 96"
      className="h-[76px] w-[76px] text-ink-faint/95 transition-colors duration-520 group-hover/empty:text-amber"
      aria-hidden="true"
    >
      <g {...shared} className="opacity-90">
        {art === 'arch' ? (
          <>
            <path d="M22 78V44a26 26 0 0 1 52 0v34" />
            <path d="M34 78V45a14 14 0 0 1 28 0v33" opacity="0.65" />
            <path d="M14 78h68" opacity="0.5" />
            <path d="M48 18v-6M45 15h6" opacity="0.5" />
          </>
        ) : null}

        {art === 'compass' ? (
          <>
            <circle cx="48" cy="48" r="30" opacity="0.55" />
            <circle cx="48" cy="48" r="20" opacity="0.35" />
            <path d="M48 18v10M48 68v10M18 48h10M68 48h10" opacity="0.6" />
            <path d="M60 36 52 52 36 60 44 44Z" />
            <circle cx="48" cy="48" r="2" />
          </>
        ) : null}

        {art === 'quill' ? (
          <>
            <path d="M30 70c10-22 26-34 40-38-4 14-16 30-38 40" />
            <path d="M30 70l-6 8M36 62l14-14" opacity="0.6" />
            <path d="M20 78h44" opacity="0.45" />
            <path d="M66 26c6 2 10 6 12 12" opacity="0.5" />
          </>
        ) : null}

        {art === 'bell' ? (
          <>
            <path d="M30 60V46a18 18 0 0 1 36 0v14l7 10H23Z" />
            <path d="M41 78a7 7 0 0 0 14 0" opacity="0.7" />
            <path d="M48 28V20" opacity="0.5" />
            <path d="M62 32c6 1 10 5 12 10" opacity="0.4" />
          </>
        ) : null}

        {art === 'bookmark' ? (
          <>
            <path d="M32 20h32v58L48 64 32 78Z" />
            <path d="M44 20v22l4-4 4 4V20" opacity="0.55" />
            <path d="M20 30v46M76 30v46" opacity="0.3" />
          </>
        ) : null}

        {art === 'messages' ? (
          <>
            <path d="M22 30h44a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H44l-14 10V64h-8a6 6 0 0 1-6-6V36a6 6 0 0 1 6-6Z" />
            <path d="M32 44h26M32 52h16" opacity="0.55" />
            <path d="M76 45v22a6 6 0 0 1-6 6H58" opacity="0.3" />
          </>
        ) : null}

        {art === 'search' ? (
          <>
            <circle cx="44" cy="44" r="20" />
            <path d="M59 59l16 16" />
            <path d="M34 44h20M44 34v20" opacity="0.45" />
          </>
        ) : null}

        {art === 'gate' ? (
          <>
            <path d="M20 82V44a28 28 0 0 1 56 0v38" opacity="0.7" />
            <path d="M32 82V46a16 16 0 0 1 32 0v36" />
            <path d="M12 82h72" opacity="0.4" />
            <path d="M48 26v-7M44.5 22.5h7" opacity="0.55" />
            <path d="M48 46v22" opacity="0.28" />
          </>
        ) : null}
      </g>
    </svg>
  )
}

/** حالة فارغة: رسم معماري يطفو، عنوان تحريري، وخطوة تالية واضحة */
export function EmptyState({
  icon: Icon,
  art = 'arch',
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'group/empty flex flex-col items-center justify-center gap-3 px-6 py-16 text-center',
        className,
      )}
    >
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute h-28 w-28 rounded-full bg-amber/[0.05] blur-2xl transition-opacity duration-520 group-hover/empty:opacity-100 md:opacity-60"
        />
        <span className="animate-float motion-reduce:animate-none">
          <Artwork art={art} />
        </span>
        {Icon ? (
          <span className="absolute -bottom-1 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-ink-faint transition-colors duration-320 group-hover/empty:border-line-strong group-hover/empty:text-amber">
            <Icon className="h-3 w-3" strokeWidth={1.6} />
          </span>
        ) : null}
      </div>

      <h3 className="display-title mt-2 text-[1.2rem] leading-snug">{title}</h3>
      {description ? (
        <p className="max-w-sm text-pretty text-[13px] leading-[1.85] text-ink-muted">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
