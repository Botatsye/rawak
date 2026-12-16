import { cn } from '@/lib/utils'

/**
 * بادج التوثيق الموحّد في كل الموقع.
 * يُعرض دائماً بجانب الاسم الظاهر خارج حاوية الصورة، فلا يُقصّ أبداً.
 * الرسم هندسي بحت (علامة صح) بلا أي وجوه أو رموز حيّة.
 */
export function VerifiedBadge({
  size = 'sm',
  className,
}: {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const dimensions = {
    sm: { box: 15, icon: 9 },
    md: { box: 18, icon: 11 },
    lg: { box: 22, icon: 13 },
  } as const

  const { box, icon } = dimensions[size]

  return (
    <span
      role="img"
      aria-label="حساب موثّق"
      title="حساب موثّق"
      className={cn('verified-badge', className)}
      style={{ width: box, height: box }}
    >
      <svg
        viewBox="0 0 24 24"
        width={icon}
        height={icon}
        aria-hidden="true"
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ display: 'block' }}
      >
        <path d="M20 6.5 9.2 17.3 4 12.1" />
      </svg>
    </span>
  )
}
