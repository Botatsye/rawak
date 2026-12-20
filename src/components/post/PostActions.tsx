'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import {
  Bookmark,
  Heart,
  MessageCircle,
  Quote,
  Repeat2,
  Share2,
} from 'lucide-react'

import { GuestPrompt } from '@/components/ui/GuestPrompt'
import { FloatingMenu } from '@/components/ui/FloatingMenu'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { useSession } from '@/components/layout/SessionProvider'
import { QuotePostModal } from '@/components/post/QuotePostModal'
import { toggleBookmarkAction, toggleLikeAction } from '@/lib/actions/interactions'
import { toggleRepostAction } from '@/lib/actions/posts'
import type { PostWithAuthor } from '@/lib/database.types'
import { POST_COMMENTS_EVENT } from '@/lib/post-events'
import { cn } from '@/lib/utils'

interface PostActionsProps {
  post: PostWithAuthor
  /** رابط الرد (اختياري؛ عند غيابه تُستخدم نافذة الرد السريع) */
  replyHref?: string
  /** يُستدعى عند اختيار الرد */
  onReply?: () => void
  /** عرض مضغوط (قوائم جانبية) */
  compact?: boolean
  /** تعطيل التفاعلات (مثال: داخل نافذة منبثقة) */
  disabled?: boolean
  /** هل التعليقات مغلقة على هذه التدوينة؟ */
  commentsDisabled?: boolean
}

/** سبع شرارات معيّنة الشكل تنطلق من مركز الأيقونة وتتلاشى */
const SPARKS = [
  { x: '-15px', y: '-13px' },
  { x: '0px', y: '-17px' },
  { x: '15px', y: '-12px' },
  { x: '17px', y: '3px' },
  { x: '12px', y: '14px' },
  { x: '0px', y: '17px' },
  { x: '-13px', y: '11px' },
]

/** رقم يتحرك كعدّاد ميكانيكي: للأعلى عند الزيادة، وللأسفل عند الإلغاء */
function RollingNumber({ value, className }: { value: number; className?: string }) {
  const [previous, setPrevious] = useState(value)
  const [direction, setDirection] = useState<'up' | 'down'>('up')

  useEffect(() => {
    if (value === previous) return
    setDirection(value > previous ? 'up' : 'down')
    setPrevious(value)
  }, [value, previous])

  return (
    <span className={cn('inline-block overflow-hidden align-bottom', className)}>
      <span
        key={`${value}-${direction}`}
        className={cn(
          'inline-block tabular-nums motion-reduce:animate-none',
          direction === 'up' ? 'animate-roll-up' : 'animate-roll-down',
        )}
      >
        {value}
      </span>
    </span>
  )
}

/**
 * شريط التفاعل: إعجاب، إعادة نشر، حفظ، رد، مشاركة.
 * جميع التفاعلات تُطبَّق فوراً مع تراجع تلقائي عند رفض الخادم.
 */
function RepostItems({ reposted, onRepost, onQuote }: { reposted: boolean; onRepost: () => void; onQuote: () => void }) {
  const cls = 'flex w-full items-center gap-2.5 rounded-editorial px-3.5 py-2.5 text-start text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink focus-visible:bg-surface-hover'
  return (
    <>
      <button type="button" role="menuitem" onClick={onRepost} className={cls}>
        <Repeat2 className="h-4 w-4" strokeWidth={1.75} />
        {reposted ? 'إلغاء إعادة النشر' : 'إعادة النشر'}
      </button>
      <button type="button" role="menuitem" onClick={onQuote} className={cls}>
        <Quote className="h-4 w-4" strokeWidth={1.75} />
        اقتباس بتعليق
      </button>
    </>
  )
}

export function PostActions({
  post,
  replyHref,
  onReply,
  compact = false,
  disabled = false,
  commentsDisabled: commentsDisabledProp = false,
}: PostActionsProps) {
  const toast = useToast()
  const { isSignedIn } = useSession()
  const [, startTransition] = useTransition()

  const [liked, setLiked] = useState(Boolean(post.liked_by_me))
  const [likeCount, setLikeCount] = useState(post.like_count)
  const [reposted, setReposted] = useState(Boolean(post.reposted_by_me))
  const [repostCount, setRepostCount] = useState(post.repost_count)
  const [bookmarked, setBookmarked] = useState(Boolean(post.bookmarked_by_me))
  const [commentsDisabled, setCommentsDisabled] = useState(
    commentsDisabledProp || Boolean((post as { comments_disabled?: boolean }).comments_disabled),
  )
  const [busy, setBusy] = useState(false)
  const [guestPrompt, setGuestPrompt] = useState(false)
  const [repostMenuOpen, setRepostMenuOpen] = useState(false)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const repostMenuRef = useRef<HTMLDivElement>(null)
  const repostButtonRef = useRef<HTMLButtonElement>(null)
  const [isBursting, setIsBursting] = useState(false)
  const burstTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const sync = () => setIsMobile(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => () => {
    if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current)
  }, [])

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ postId: string; disabled: boolean }>).detail
      if (detail?.postId === post.id) setCommentsDisabled(detail.disabled)
    }
    window.addEventListener(POST_COMMENTS_EVENT, handler)
    return () => window.removeEventListener(POST_COMMENTS_EVENT, handler)
  }, [post.id])

  // نبضات بصرية لمرة واحدة عند كل تفاعل
  const [likeBurst, setLikeBurst] = useState(0)
  const [repostBurst, setRepostBurst] = useState(0)
  const [bookmarkBurst, setBookmarkBurst] = useState(0)

  // مزامنة الحالة عند تغيّر التدوينة المعروضة، دون المساس بالتحديث المتفائل
  useEffect(() => {
    setLiked(Boolean(post.liked_by_me))
    setLikeCount(post.like_count)
    setReposted(Boolean(post.reposted_by_me))
    setRepostCount(post.repost_count)
    setBookmarked(Boolean(post.bookmarked_by_me))
  }, [post.id, post.like_count, post.repost_count, post.liked_by_me, post.reposted_by_me, post.bookmarked_by_me])

  const requireAuth = () => {
    if (isSignedIn) return true
    setGuestPrompt(true)
    return false
  }

  const onLike = () => {
    if (disabled || busy || !requireAuth()) return

    const previousLiked = liked
    const previousCount = likeCount

    setLikeBurst((count) => count + 1)
    if (!previousLiked) {
      setIsBursting(true)
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current)
      burstTimerRef.current = window.setTimeout(() => setIsBursting(false), 400)
    }
    setBusy(true)
    setLiked(!previousLiked)
    setLikeCount(previousCount + (previousLiked ? -1 : 1))

    startTransition(async () => {
      try {
        const result = await toggleLikeAction(post.id)
        if (!result.ok) {
          setLiked(previousLiked)
          setLikeCount(previousCount)
          toast(result.error, 'error')
          return
        }
        setLiked(result.data.liked)
        setLikeCount(result.data.likeCount)
      } finally {
        setBusy(false)
      }
    })
  }

  const onRepost = () => {
    if (disabled || busy || !requireAuth()) return
    setRepostMenuOpen(false)

    const previousReposted = reposted
    const previousCount = repostCount

    setRepostBurst((count) => count + 1)
    setBusy(true)
    setReposted(!previousReposted)
    setRepostCount(previousCount + (previousReposted ? -1 : 1))

    startTransition(async () => {
      try {
        const result = await toggleRepostAction(post.id)
        if (!result.ok) {
          setReposted(previousReposted)
          setRepostCount(previousCount)
          toast(result.error, 'error')
          return
        }
        setReposted(result.data.reposted)
        setRepostCount(result.data.repostCount)
      } finally {
        setBusy(false)
      }
    })
  }

  const onBookmark = () => {
    if (disabled || busy || !requireAuth()) return

    const previous = bookmarked
    setBookmarkBurst((count) => count + 1)
    setBusy(true)
    setBookmarked(!previous)

    startTransition(async () => {
      try {
        const result = await toggleBookmarkAction(post.id)
        if (!result.ok) {
          setBookmarked(previous)
          toast(result.error, 'error')
          return
        }
        setBookmarked(result.data.bookmarked)
        toast(
          result.data.bookmarked
            ? 'تم حفظ التدوينة في المحفوظات.'
            : 'تمت إزالة التدوينة من المحفوظات.',
          'success',
        )
      } finally {
        setBusy(false)
      }
    })
  }

  const onShare = async () => {
    const url = `${window.location.origin}/post/${post.id}`
    try {
      await navigator.clipboard.writeText(url)
      toast('تم نسخ رابط التدوينة.', 'success')
    } catch {
      toast('تعذّر نسخ الرابط؛ انسخه يدوياً من شريط العنوان.', 'error')
    }
  }

  const buttonClass = cn(
    'relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-editorial px-1.5 py-1.5 sm:min-h-9 sm:min-w-9 sm:gap-1.5 sm:px-2',
    'text-[13px] text-ink-muted transition-[color,background-color,transform] duration-180 ease-spring',
    'hover:bg-surface-hover hover:text-ink active:scale-[0.94]',
    'disabled:opacity-60 disabled:active:scale-100',
  )

  return (
    <>
      <div className={cn('flex max-w-full items-center', compact ? 'gap-0.5' : 'gap-0.5 sm:gap-2')}>
        {replyHref ? (
          commentsDisabled ? (
            <span
              className={cn(buttonClass, 'cursor-not-allowed opacity-50')}
              aria-label="التعليقات مغلقة على هذه التدوينة"
              title="التعليقات مغلقة على هذه التدوينة"
            >
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
              {post.reply_count > 0 ? (
                <span className="tabular-nums">{post.reply_count}</span>
              ) : null}
            </span>
          ) : (
            <Link href={replyHref} className={buttonClass} aria-label="رد على التدوينة">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
              {post.reply_count > 0 ? (
                <span className="tabular-nums">{post.reply_count}</span>
              ) : null}
            </Link>
          )
        ) : (
          <button
            type="button"
            onClick={() => {
              if (commentsDisabled) return
              if (!requireAuth()) return
              onReply?.()
            }}
            disabled={commentsDisabled}
            className={buttonClass}
            aria-label={commentsDisabled ? 'التعليقات مغلقة على هذه التدوينة' : 'رد على التدوينة'}
            title={commentsDisabled ? 'التعليقات مغلقة على هذه التدوينة' : undefined}
          >
            <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
            {post.reply_count > 0 ? (
              <span className="tabular-nums">{post.reply_count}</span>
            ) : null}
          </button>
        )}

        {/* إعادة النشر: قائمة بخيارين، وإعادة النشر المباشرة عند الاختيار */}
        <div ref={repostMenuRef} className="relative">
          <button
            ref={repostButtonRef}
            type="button"
            onClick={() => {
              if (disabled || busy || !requireAuth()) return
              setRepostMenuOpen((value) => !value)
            }}
            disabled={disabled || busy}
            className={cn(buttonClass, reposted && 'text-success hover:text-success')}
            aria-label={reposted ? 'خيارات إعادة النشر' : 'خيارات إعادة النشر والاقتباس'}
            aria-haspopup="menu"
            aria-expanded={repostMenuOpen}
            aria-pressed={reposted}
          >
            <span className="relative flex items-center justify-center">
              <Repeat2
                key={repostBurst}
                className={cn(
                  'h-4 w-4 transition-transform duration-520 ease-spring motion-reduce:animate-none',
                  reposted && 'animate-[icon-pop_520ms_cubic-bezier(0.34,1.56,0.64,1)]',
                )}
                strokeWidth={1.75}
              />
              {repostBurst > 0 ? (
                <span
                  key={`ring-${repostBurst}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 -ml-3 -mt-3 h-6 w-6 rounded-full border border-success/70 animate-ring-out motion-reduce:hidden"
                />
              ) : null}
            </span>
            {repostCount > 0 ? <RollingNumber value={repostCount} /> : null}
          </button>

        </div>
        <FloatingMenu
          open={repostMenuOpen && !isMobile}
          anchorRef={repostButtonRef}
          onClose={() => setRepostMenuOpen(false)}
          width={200}
          label="إعادة النشر والاقتباس"
        >
          <RepostItems reposted={reposted} onRepost={onRepost} onQuote={() => { setRepostMenuOpen(false); setQuoteOpen(true) }} />
        </FloatingMenu>
        <Modal
          open={repostMenuOpen && isMobile}
          onClose={() => setRepostMenuOpen(false)}
          title="إعادة النشر والاقتباس"
          size="md"
        >
          <div className="-mx-2 flex flex-col">
            <RepostItems reposted={reposted} onRepost={onRepost} onQuote={() => { setRepostMenuOpen(false); setQuoteOpen(true) }} />
          </div>
        </Modal>

        {/* الإعجاب: انضغاط، قفزة نابضة، وانفجار شرارات هندسية */}
        <button
          type="button"
          onClick={onLike}
          disabled={disabled || busy}
          className={cn(buttonClass, liked && 'text-crimson hover:text-crimson')}
          aria-label={liked ? 'إلغاء الإعجاب' : 'إعجاب'}
          aria-pressed={liked}
        >
          <span className="relative flex items-center justify-center">
            <Heart
              key={`heart-${likeBurst}`}
              className={cn(
                'h-4 w-4 motion-reduce:animate-none',
                liked ? 'fill-crimson text-crimson' : '',
                isBursting && liked && likeBurst > 0 && 'animate-icon-pop',
              )}
              strokeWidth={1.75}
            />
            {liked && isBursting && likeBurst > 0 ? (
              <span aria-hidden="true" className="pointer-events-none absolute inset-0">
                <span className="absolute left-1/2 top-1/2 -ml-3 -mt-3 h-6 w-6 rounded-full border border-amber/70 animate-ring-out motion-reduce:hidden" />
                {SPARKS.map((spark, index) => (
                  <span
                    key={`${likeBurst}-${index}`}
                    className={cn(
                      'absolute left-1/2 top-1/2 h-[3px] w-[3px] rounded-[1px] animate-spark-out motion-reduce:hidden',
                      index % 2 === 0 ? 'bg-amber' : 'bg-accent',
                    )}
                    style={
                      {
                        '--sx': spark.x,
                        '--sy': spark.y,
                        animationDelay: `${index * 12}ms`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </span>
            ) : null}
          </span>
          {likeCount > 0 ? <RollingNumber value={likeCount} /> : null}
        </button>

        {/* الحفظ: هبوط وارتداد مع لمعة نحاسية */}
        <button
          type="button"
          onClick={onBookmark}
          disabled={disabled || busy}
          className={cn(buttonClass, bookmarked && 'text-amber hover:text-amber')}
          aria-label={bookmarked ? 'إزالة من المحفوظات' : 'حفظ التدوينة'}
          aria-pressed={bookmarked}
        >
          <span className="relative flex items-center justify-center">
            <Bookmark
              key={`bookmark-${bookmarkBurst}`}
              className={cn(
                'h-4 w-4 motion-reduce:animate-none',
                bookmarked ? 'fill-amber text-amber animate-drop-in' : '',
                bookmarkBurst > 0 && !bookmarked && 'animate-icon-pop',
              )}
              strokeWidth={1.75}
            />
            {bookmarkBurst > 0 && bookmarked ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-full bg-amber/25 animate-ring-out motion-reduce:hidden"
              />
            ) : null}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void onShare()}
          className={buttonClass}
          aria-label="نسخ رابط التدوينة"
        >
          <Share2 className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <GuestPrompt open={guestPrompt} onClose={() => setGuestPrompt(false)} action="التفاعل مع التدوينة" />
      <QuotePostModal open={quoteOpen} onClose={() => setQuoteOpen(false)} post={post} />
    </>
  )
}
