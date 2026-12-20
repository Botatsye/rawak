'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'

import { PostActions } from '@/components/post/PostActions'
import { PostCard } from '@/components/post/PostCard'
import { PostComposer } from '@/components/post/PostComposer'
import { RichText } from '@/components/post/RichText'
import { MediaGallery } from '@/components/post/MediaGallery'
import { PollCard } from '@/components/post/PollCard'
import { QuotedPostCard } from '@/components/post/QuotedPostCard'
import { PostOverflowMenu } from '@/components/post/PostOverflowMenu'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { GenderBadge } from '@/components/ui/GenderBadge'
import { POST_COMMENTS_EVENT } from '@/lib/post-events'
import { useSession } from '@/components/layout/SessionProvider'
import type { PostWithAuthor } from '@/lib/database.types'
import { mediaUrls, publicMediaUrl } from '@/lib/storage'
import { arabicPlural, formatFullDate, formatRelativeTime } from '@/lib/utils'

interface ThreadViewProps {
  post: PostWithAuthor
  ancestors: PostWithAuthor[]
  replies: PostWithAuthor[]
  viewerId: string | null
  /** هل يوجد أسلاف غير مرئيين؟ */
  hasMissingAncestors: boolean
  /** بقية أجزاء السلسلة إن كانت هذه التدوينة جزأها الأول */
  threadParts?: PostWithAuthor[]
}

const ReplyModal = dynamic(
  () => import('@/components/post/ReplyModal').then((module) => module.ReplyModal),
  { ssr: false },
)

/** صفحة الخيط: سلسلة الأسلاف، التدوينة البطلة، الردود */
export function ThreadView({
  post,
  ancestors,
  replies,
  viewerId,
  hasMissingAncestors,
  threadParts = [],
}: ThreadViewProps) {
  const router = useRouter()
  const { isSignedIn } = useSession()
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyCount, setReplyCount] = useState(post.reply_count)
  const [commentsDisabled, setCommentsDisabled] = useState(Boolean(post.comments_disabled))

  const images = mediaUrls(post.media_paths)

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ postId: string; disabled: boolean }>).detail
      if (detail?.postId === post.id) setCommentsDisabled(detail.disabled)
    }
    window.addEventListener(POST_COMMENTS_EVENT, handler)
    return () => window.removeEventListener(POST_COMMENTS_EVENT, handler)
  }, [post.id])

  return (
    <div>
      {/* سلسلة الأسلاف */}
      {ancestors.length > 0 || hasMissingAncestors ? (
        <div className="border-b border-line">
          {hasMissingAncestors ? (
            <div className="mx-4 my-3 rounded-editorial border border-line bg-surface px-3 py-2.5 text-[12px] text-ink-muted sm:mx-5">
              هذه التدوينة غير متاحة أو تم إخفاؤها.
            </div>
          ) : null}

          {ancestors.map((ancestor) => (
            <div key={ancestor.id} className="border-b border-line last:border-b-0">
              <PostCard post={ancestor} viewerId={viewerId} threaded />
            </div>
          ))}
        </div>
      ) : null}

      {/* التدوينة البطلة */}
      <article className="relative border-b border-line px-4 py-5 sm:px-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-amber/[0.04] to-transparent"
        />
        <div className="relative flex gap-3">
          <Avatar
            src={publicMediaUrl(post.author.avatar_path, 'avatars')}
            name={post.author.full_name}
            size={48}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[15px] font-semibold text-ink">
                    {post.author.full_name}
                  </span>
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
                >
                  {formatRelativeTime(post.created_at)}
                </time>
                {post.edited_at ? (
                  <span className="whitespace-nowrap text-[12px] text-ink-faint">· مُعدّلة</span>
                ) : null}
              </div>

              <PostOverflowMenu post={post} onDeleted={() => router.push('/')} />
            </div>

            <RichText text={post.body} large className="mt-2" />

            {post.quoted_post_id ? (
              <QuotedPostCard quoted={post.quoted} missing={post.quoted_missing} />
            ) : null}

            {post.poll ? <PollCard poll={post.poll} /> : null}

            {images.length > 0 ? (
              <MediaGallery images={images} className="mt-3" alt="وسائط التدوينة" priority />
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
              <div className="flex items-center gap-3 text-[12px] text-ink-muted">
                <span>
                  <span className="font-medium text-ink">{replyCount}</span> رد
                </span>
                <span>
                  <span className="font-medium text-ink">{post.repost_count}</span> إعادة نشر
                </span>
                <span>
                  <span className="font-medium text-ink">{post.like_count}</span> إعجاب
                </span>
              </div>

              <PostActions
                post={post}
                replyHref={`/post/${post.id}`}
                onReply={() => setReplyOpen(true)}
                commentsDisabled={commentsDisabled}
              />
            </div>
          </div>
        </div>
      </article>

      {/* بقية أجزاء السلسلة: خط عمودي في جهة البداية */}
      {threadParts.length > 0 ? (
        <div className="relative border-b border-line">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-2 start-[34px] w-px bg-line sm:start-[38px]"
          />
          <p className="px-4 pt-3 text-[12px] text-ink-muted sm:px-5">
            سلسلة ·{' '}
            {arabicPlural(post.thread_count ?? threadParts.length + 1, 'جزء', 'جزآن', 'أجزاء', 'جزءاً')}
          </p>
          <div className="mt-1 divide-y divide-line">
            {threadParts.map((part) => (
              <PostCard key={part.id} post={part} viewerId={viewerId} threaded />
            ))}
          </div>
        </div>
      ) : null}

      {/* محرّر الرد */}
      {isSignedIn ? (
        commentsDisabled ? (
          <div className="border-b border-line px-4 py-4 sm:px-5">
            <p className="text-[13px] text-ink-muted">التعليقات مغلقة على هذه التدوينة.</p>
          </div>
        ) : (
          <div className="border-b border-line px-4 py-4 sm:px-5">
            <PostComposer
              parentId={post.id}
              replyToUsername={post.author.username}
              placeholder={`ردّ على @${post.author.username}…`}
              submitLabel="رد"
              compact
              onSuccess={() => {
                setReplyCount((count) => count + 1)
                router.refresh()
              }}
            />
          </div>
        )
      ) : (
        <div className="border-b border-line px-4 py-4 sm:px-5">
          <p className="text-[13px] text-ink-muted">
            سجّل الدخول للمشاركة في هذا النقاش.
          </p>
        </div>
      )}

      {/* الردود */}
      {replies.length === 0 ? (
        <EmptyState
          art="quill"
          title="لا توجد ردود بعد"
          description="اكتب أول رد، وليكن هادئاً ومفيداً."
        />
      ) : (
        <div className="divide-y divide-line">
          {replies.map((reply, index) => (
            <div
              key={reply.id}
              className="stagger-in motion-reduce:animate-none"
              style={{ '--stagger': Math.min(index, 6) } as React.CSSProperties}
            >
              <PostCard post={reply} viewerId={viewerId} />
            </div>
          ))}
        </div>
      )}

      {replyOpen ? (
        <ReplyModal open onClose={() => setReplyOpen(false)} post={post} />
      ) : null}
    </div>
  )
}
