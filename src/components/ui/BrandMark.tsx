import { cn } from '@/lib/utils'

/**
 * علامة رَواق المعمارية: قوس الرواق بخطّين متقابلين — شامبانيا وعقيق — على قاعدة أفقية.
 * الرسم هندسي بحت، لا وجوه ولا كائنات حيّة.
 */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className={cn(
        'shrink-0 transition-transform duration-520 ease-spring group-hover:scale-[1.07]',
        className,
      )}
    >
      <g
        fill="none"
        strokeLinecap="round"
        className="transition-[filter] duration-520 group-hover:drop-shadow-[0_0_6px_rgba(212,193,169,0.35)]"
      >
        <path
          d="M16 4.6c4.05 0 7.35 3.3 7.35 7.35V27.4"
          stroke="rgb(var(--accent-secondary))"
          strokeWidth="2.1"
          opacity="0.92"
        />
        <path
          d="M16 4.6c-4.05 0-7.35 3.3-7.35 7.35V27.4"
          stroke="rgb(var(--accent-primary))"
          strokeWidth="2.1"
        />
        <path d="M5.6 27.4h20.8" stroke="currentColor" strokeWidth="1.9" opacity="0.55" />
        <path
          d="M11.7 16.6v10.8M20.3 16.6v10.8"
          stroke="currentColor"
          strokeWidth="1.3"
          opacity="0.26"
        />
      </g>
    </svg>
  )
}

/** الشعار الكامل: العلامة + الاسم بخط تحريري */
export function Wordmark({
  size = 28,
  className,
  showText = true,
}: {
  size?: number
  className?: string
  showText?: boolean
}) {
  return (
    <span className={cn('group inline-flex items-center gap-2', className)}>
      <BrandMark size={size} className="text-ink" />
      {showText ? (
        <span className="font-display text-[1.35rem] leading-none text-ink transition-colors duration-320 group-hover:text-amber">
          رَواق
        </span>
      ) : null}
    </span>
  )
}
