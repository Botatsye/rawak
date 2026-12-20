import { cn } from '@/lib/utils'

/**
 * شارة التوثيق الموحّدة في كل الموقع: ختم نجفي مُسنّن بلون العقيق
 * مع علامة صح موسّطة. تُعرض دائماً بجانب الاسم خارج حاوية الصورة، فلا تُقصّ أبداً.
 */
export function VerifiedBadge({
  size = 'sm',
  className,
}: {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const dimensions = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
  } as const

  return (
    <span
      role="img"
      aria-label="حساب موثّق"
      title="حساب موثّق"
      className={cn(
        'verified-badge inline-block shrink-0 align-middle text-[rgb(var(--text-on-accent))]',
        dimensions[size],
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="block h-full w-full" aria-hidden="true" focusable="false">
        <path
          className="verified-badge-seal"
          d="M21.5 12Q24.2 15.3 20.2 16.8Q20.9 20.9 16.8 20.2Q15.3 24.2 12 21.5Q8.7 24.2 7.2 20.2Q3.1 20.9 3.8 16.8Q-0.2 15.3 2.5 12Q-0.2 8.7 3.8 7.2Q3.1 3.1 7.2 3.8Q8.7 -0.2 12 2.5Q15.3 -0.2 16.8 3.8Q20.9 3.1 20.2 7.2Q24.2 8.7 21.5 12Z"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        <path
          d="M7.6 12.2 10.7 15.3 16.4 9.3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}
