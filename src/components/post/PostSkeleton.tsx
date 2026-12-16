import { cn } from '@/lib/utils'

/**
 * هياكل تحميل بموجة لمعان دافئة تتحرك من اليمين إلى اليسار،
 * بأبعاد تطابق البطاقات الفعلية لتفادي قفز التخطيط.
 */
function Bar({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'shimmer-sweep rounded-[3px] bg-surface-raised',
        className,
      )}
    />
  )
}

export function PostSkeleton() {
  return (
    <div className="flex gap-3 border-b border-line px-4 py-4 sm:px-5">
      <div className="shimmer-sweep h-[42px] w-[42px] shrink-0 rounded-full bg-surface" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center gap-2">
          <Bar className="h-3 w-24" />
          <Bar className="h-3 w-16" />
        </div>
        <Bar className="h-3 w-full" />
        <Bar className="h-3 w-4/5" />
        <div className="flex gap-4 pt-1">
          <Bar className="h-3.5 w-10" />
          <Bar className="h-3.5 w-10" />
          <Bar className="h-3.5 w-10" />
        </div>
      </div>
    </div>
  )
}

/** هيكل تحميل بطاقة التدوينة البطلة */
export function PostHeroSkeleton() {
  return (
    <div className="space-y-3 px-4 py-5 sm:px-5">
      <div className="flex items-center gap-3">
        <div className="shimmer-sweep h-12 w-12 shrink-0 rounded-full bg-surface" />
        <div className="space-y-2">
          <Bar className="h-3.5 w-32" />
          <Bar className="h-3 w-24" />
        </div>
      </div>
      <Bar className="h-4 w-full" />
      <Bar className="h-4 w-11/12" />
      <Bar className="h-4 w-2/3" />
    </div>
  )
}

export function FeedSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={cn('divide-y divide-line border-b border-line')}>
      {Array.from({ length: count }).map((_, index) => (
        <PostSkeleton key={index} />
      ))}
    </div>
  )
}
