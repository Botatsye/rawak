'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Pin } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { MediaGallery } from '@/components/post/MediaGallery'
import { PollCard } from '@/components/post/PollCard'
import { PostActions } from '@/components/post/PostActions'
import { PostOverflowMenu } from '@/components/post/PostOverflowMenu'
import { QuotedPostCard } from '@/components/post/QuotedPostCard'
import { RichText } from '@/components/post/RichText'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { GenderBadge } from '@/components/ui/GenderBadge'
import { POST_COMMENTS_EVENT } from '@/lib/post-events'
import { useSpotlight } from '@/components/ui/useSpotlight'
import type { PostWithAuthor } from '@/lib/database.types'
import { mediaUrls, publicMediaUrl } from '@/lib/storage'
import { arabicPlural, cn, formatFullDate, formatRelativeTime } from '@/lib/utils'

interface PostCardProps {
  post: PostWithAuthor
  /** معرّف المشاهد الحالي */
  viewerId?: string | null
  /** خطّ الاتصال البصري مع التدوينة الأصلية */
  threaded?: boolean
  /** حجم الخط أكبر (التدوينة البطلة) */
  large?: boolean
  /** إظهار شريط الردود */
  showReplyCount?: boolean
  /** هل هذه التدوينة مثبّتة في الملف الشخصي؟ */
  pinned?: boolean
  onDeleted?: () => void
}

/** بطاقة التدوينة — البنية التحريرية الموحّدة في كل المنصات */
const ReplyModal = dynamic(
  () => import('@/components/post/ReplyModal').then((module) => module.ReplyModal),
  { ssr: false },
)

export function PostCard({
  post,
  viewerId = null,
  threaded = false,
  large = false,
  pinned = false,
  onDeleted,
}: PostCardProps) {
  const [replyOpen, setReplyOpen] = useState(false)
  const [commentsDisabled, setCommentsDisabled] = useState(Boolean(post.comments_disabled))
  const spotlightRef = useSpotlight<HTMLElement>()
  const images = mediaUrls(post.media_paths)
  const isEmptyRepost = Boolean(post.repost_of_id) && !post.body && images.length === 0
  const threadCount = post.thread_count ?? 0

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ postId: string; disabled: boolean }>).detail
      if (detail?.postId === post.id) setCommentsDisabled(detail.disabled)
    }
    window.addEventListener(POST_COMMENTS_EVENT, handler)
    return () => window.removeEventListener(POST_COMMENTS_EVENT, handler)
  }, [post.id])

  return (
    <article
      ref={spotlightRef}
      className={cn(
        'lantern group/card relative px-4 py-4 transition-colors duration-180 hover:bg-surface/40 sm:px-5',
        threaded && 'border-e border-line ps-5',
      )}
    >
      {pinned ? (
        <p className="mb-2 flex items-center gap-1.5 text-[12px] text-ink-muted">
          <Pin className="h-3.5 w-3.5" strokeWidth={1.75} />
          مثبّتة في الملف الشخصي
        </p>
      ) : null}

      {post.reposters && post.reposters.length > 0 ? (
        <p className="mb-2 text-[12px] text-ink-muted">
          أعاد النشر{' '}
          {post.reposters.map((reposter, index) => (
            <span key={reposter.id}>
              {index > 0 ? '، ' : ''}
              <Link
                href={`/profile/${reposter.username}`}
                className="font-medium text-ink-soft transition hover:text-accent-text"
              >
                {reposter.full_name}
              </Link>
            </span>
          ))}
        </p>
      ) : post.reposter ? (
        <p className="mb-2 text-[12px] text-ink-muted">
          أعاد النشر{' '}
          <Link
            href={`/profile/${post.reposter.username}`}
            className="font-medium text-ink-soft transition hover:text-accent-text"
          >
            {post.reposter.full_name}
          </Link>
        </p>
      ) : null}

      <div className="flex gap-3">
        <div className="shrink-0">
          <Link href={`/profile/${post.author.username}`} aria-label={`حساب ${post.author.full_name}`}>
            <Avatar
              src={publicMediaUrl(post.author.avatar_path, 'avatars')}
              name={post.author.full_name}
              size={large ? 48 : 42}
            />
          </Link>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Link
                  href={`/profile/${post.author.username}`}
                  className="truncate text-[15px] font-semibold text-ink transition-colors duration-180 hover:text-amber"
                >
                  {post.author.full_name}
                </Link>
                {post.author.is_verified ? <VerifiedBadge size="sm" /> : null}
                <GenderBadge gender={post.author.gender} />
              </span>
              <span className="truncate text-[13px] text-ink-muted" dir="ltr">
                @{post.author.username}
              </span>
              <span className="text-ink-faint" aria-hidden>
                ·
              </span>
              <time
                dateTime={post.created_at}
                title={formatFullDate(post.created_at)}
                className="text-[13px] whitespace-nowrap text-ink-muted"
                suppressHydrationWarning
              >
                {formatRelativeTime(post.created_at)}
              </time>
              {post.edited_at ? (
                <span className="whitespace-nowrap text-[12px] text-ink-faint">· مُعدّلة</span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <PostOverflowMenu post={post} pinned={pinned} onDeleted={onDeleted} />
            </div>
          </div>

          {post.parent_author && post.parent_id ? (
            <p className="mt-1.5 text-[12px] text-ink-muted">
              ردّ على{' '}
              <Link
                href={`/post/${post.parent_id}`}
                className="text-ink-soft transition hover:text-accent-text"
                dir="ltr"
              >
                @{post.parent_author.username}
              </Link>
            </p>
          ) : null}

          {isEmptyRepost ? (
            <p className="mt-2 text-[14px] text-ink-faint">التدوينة الأصلية لم تعد متاحة.</p>
          ) : (
            <RichText text={post.body} large={large} className="mt-1.5" />
          )}

          {post.quoted_post_id ? (
            <QuotedPostCard quoted={post.quoted} missing={post.quoted_missing} />
          ) : null}

          {post.poll ? <PollCard poll={post.poll} /> : null}

          {images.length > 0 ? (
            <MediaGallery images={images} className="mt-3" alt="وسائط التدوينة" />
          ) : null}

          {threadCount > 1 ? (
            <Link
              href={`/post/${post.id}`}
              className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted transition hover:text-amber"
            >
              سلسلة · {arabicPlural(threadCount, 'جزء واحد', 'جزءان', 'أجزاء', 'جزءاً')}
            </Link>
          ) : null}

          <div className="mt-3 flex items-center justify-between gap-3">
            <PostActions
              post={post}
              replyHref={`/post/${post.id}`}
              onReply={() => setReplyOpen(true)}
              commentsDisabled={commentsDisabled}
            />
          </div>
          {commentsDisabled ? (
            <p className="mt-2 text-[12px] text-ink-muted">التعليقات مغلقة على هذه التدوينة.</p>
          ) : null}
        </div>
      </div>

      {replyOpen ? (
        <ReplyModal
          open
          onClose={() => setReplyOpen(false)}
          post={post}
          commentsDisabled={commentsDisabled}
        />
      ) : null}
    </article>
  )
}
