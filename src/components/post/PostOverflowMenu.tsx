'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import {
  ImageDown,
  MessageCircle,
  MessageCircleOff,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  ShieldAlert,
  Trash2,
  VolumeX,
  Volume2,
} from 'lucide-react'

import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { GuestPrompt } from '@/components/ui/GuestPrompt'
import { useToast } from '@/components/ui/Toast'
import { useSession } from '@/components/layout/SessionProvider'
import { deletePostAction, setPostCommentsDisabledAction, togglePinPostAction } from '@/lib/actions/posts'
import { dispatchPostComments } from '@/lib/post-events'
import { EDIT_WINDOW_MS } from '@/lib/post-schema'
import { blockUserAction } from '@/lib/actions/moderation'
import { muteUserAction, unmuteUserAction } from '@/lib/actions/relations'
import type { PostWithAuthor } from '@/lib/database.types'

interface PostOverflowMenuProps {
  post: PostWithAuthor
  /** هل التدوينة مثبّتة في الملف الشخصي الآن؟ */
  pinned?: boolean
  onDeleted?: () => void
}

const ReportModal = dynamic(
  () => import('@/components/post/ReportModal').then((module) => module.ReportModal),
  { ssr: false },
)
const EditPostModal = dynamic(
  () => import('@/components/post/EditPostModal').then((module) => module.EditPostModal),
  { ssr: false },
)
const ShareCardModal = dynamic(
  () => import('@/components/post/ShareCardModal').then((module) => module.ShareCardModal),
  { ssr: false },
)

/** قائمة الخيارات الإضافية للتدوينة (⋯) */
export function PostOverflowMenu({ post, pinned = false, onDeleted }: PostOverflowMenuProps) {
  const postId = post.id
  const authorId = post.author_id
  const authorUsername = post.author.username
  const body = post.body
  const createdAt = post.created_at
  const toast = useToast()
  const router = useRouter()
  const { user, isSignedIn } = useSession()
  const isAuthor = user?.id === authorId
  const [open, setOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [guestPrompt, setGuestPrompt] = useState(false)
  const [pinPending, setPinPending] = useState(false)
  const [muted, setMuted] = useState(Boolean(post.muted_by_me))
  const [mutePending, setMutePending] = useState(false)
  const [commentsDisabled, setCommentsDisabled] = useState(Boolean(post.comments_disabled))
  const [commentsPending, setCommentsPending] = useState(false)
  const [canEdit, setCanEdit] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // المهلة تُحسب في المتصفح فقط، فلا يختلف الخادم عن العميل
  useEffect(() => {
    const age = Date.now() - new Date(createdAt).getTime()
    setCanEdit(Number.isFinite(age) && age <= EDIT_WINDOW_MS)
  }, [createdAt])

  useEffect(() => {
    if (!open) return

    const onClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        return
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
      )
      if (items.length === 0) return
      event.preventDefault()
      const currentIndex = items.indexOf(document.activeElement as HTMLElement)
      let nextIndex: number
      if (currentIndex === -1) {
        nextIndex = event.key === 'ArrowDown' ? 0 : items.length - 1
      } else if (event.key === 'ArrowDown') {
        nextIndex = (currentIndex + 1) % items.length
      } else {
        nextIndex = (currentIndex - 1 + items.length) % items.length
      }
      items[nextIndex]?.focus()
    }

    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const confirmDelete = async () => {
    const result = await deletePostAction(postId)
    setDeleteOpen(false)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    toast(result.message ?? 'تم حذف التدوينة.', 'success')
    onDeleted?.()
  }

  const confirmBlock = async () => {
    const result = await blockUserAction(authorId)
    setBlockOpen(false)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    toast(result.message ?? 'تم حظر الحساب.', 'success')
  }

  const toggleMute = async () => {
    if (mutePending) return
    if (!isSignedIn) {
      setGuestPrompt(true)
      return
    }
    setMutePending(true)
    try {
      const result = muted ? await unmuteUserAction(authorId) : await muteUserAction(authorId)
      if (!result.ok) {
        toast(result.error, 'error')
        return
      }
      setMuted(!muted)
      toast(result.message ?? 'تم تحديث الكتم.', 'success')
      router.refresh()
    } finally {
      setMutePending(false)
    }
  }

  const toggleComments = async () => {
    if (commentsPending) return
    setCommentsPending(true)
    try {
      const next = !commentsDisabled
      const result = await setPostCommentsDisabledAction(postId, next)
      if (!result.ok) {
        toast(result.error, 'error')
        return
      }
      setCommentsDisabled(next)
      dispatchPostComments(postId, next)
      toast(result.message ?? 'تم تحديث إعدادات التعليقات.', 'success')
      router.refresh()
    } finally {
      setCommentsPending(false)
    }
  }

  const togglePin = async () => {
    if (pinPending) return
    setPinPending(true)
    try {
      const result = await togglePinPostAction(postId)
      if (!result.ok) {
        toast(result.error, 'error')
        return
      }
      toast(result.message ?? 'تم تحديث التثبيت.', 'success')
      router.refresh()
    } finally {
      setPinPending(false)
    }
  }

  const itemClass =
    'flex w-full items-center gap-2.5 px-3.5 py-2 text-start text-[13px] transition hover:bg-surface-hover hover:text-ink'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="خيارات إضافية"
        aria-haspopup="menu"
        aria-expanded={open}
        className="sheen -me-2.5 inline-flex h-11 w-11 items-center justify-center rounded-editorial text-ink-faint transition duration-180 ease-spring hover:bg-surface-hover hover:text-amber active:scale-95"
      >
        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          className="surface-lift absolute end-0 z-40 mt-1 w-56 origin-top-left overflow-hidden rounded-editorial py-1 shadow-xl animate-pop-in motion-reduce:animate-none rtl:origin-top-right"
        >
          {isAuthor ? (
            <>
              {canEdit ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    setEditOpen(true)
                  }}
                  className={`${itemClass} text-ink-soft`}
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                  تعديل التدوينة
                </button>
              ) : null}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  void togglePin()
                }}
                className={`${itemClass} text-ink-soft`}
              >
                {pinned ? (
                  <PinOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Pin className="h-4 w-4" strokeWidth={1.75} />
                )}
                {pinned ? 'إلغاء التثبيت' : 'تثبيت في الملف الشخصي'}
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={commentsPending}
                onClick={() => {
                  setOpen(false)
                  void toggleComments()
                }}
                className={`${itemClass} text-ink-soft`}
              >
                {commentsDisabled ? (
                  <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <MessageCircleOff className="h-4 w-4" strokeWidth={1.75} />
                )}
                {commentsDisabled ? 'فتح التعليقات' : 'إغلاق التعليقات'}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  setShareOpen(true)
                }}
                className={`${itemClass} text-ink-soft`}
              >
                <ImageDown className="h-4 w-4" strokeWidth={1.75} />
                مشاركة كصورة
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  setDeleteOpen(true)
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-start text-[13px] text-crimson transition hover:bg-crimson/10"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                حذف التدوينة
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  setShareOpen(true)
                }}
                className={`${itemClass} text-ink-soft`}
              >
                <ImageDown className="h-4 w-4" strokeWidth={1.75} />
                مشاركة كصورة
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  if (!isSignedIn) {
                    setGuestPrompt(true)
                    return
                  }
                  setReportOpen(true)
                }}
                className={`${itemClass} text-ink-soft`}
              >
                <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                إبلاغ عن محتوى مخالف
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  void toggleMute()
                }}
                className={`${itemClass} text-ink-soft`}
              >
                {muted ? <Volume2 className="h-4 w-4" strokeWidth={1.75} /> : <VolumeX className="h-4 w-4" strokeWidth={1.75} />}
                {muted ? 'إلغاء كتم' : 'كتم'} <span dir="ltr">@{authorUsername}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  if (!isSignedIn) {
                    setGuestPrompt(true)
                    return
                  }
                  setBlockOpen(true)
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-start text-[13px] text-crimson transition hover:bg-crimson/10"
              >
                <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                حظر <span dir="ltr">@{authorUsername}</span>
              </button>
            </>
          )}
        </div>
      ) : null}

      {reportOpen ? (
        <ReportModal open onClose={() => setReportOpen(false)} postId={postId} />
      ) : null}

      <GuestPrompt
        open={guestPrompt}
        onClose={() => setGuestPrompt(false)}
        action="الإبلاغ عن المحتوى أو حظر الحساب"
      />

      <ConfirmDialog
        open={deleteOpen}
        title="حذف التدوينة"
        description="سيُحذف محتوى التدوينة نهائياً ولا يمكن التراجع عن هذا الإجراء."
        confirmLabel="حذف التدوينة"
        cancelLabel="تراجع"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <ConfirmDialog
        open={blockOpen}
        title="حظر هذا الحساب"
        description={`سيُقطع بينك وبين @${authorUsername} كل العلاقات: المتابعة، والرسائل، وظهور تدويناته في خلاصاتك.`}
        confirmLabel="حظر الحساب"
        cancelLabel="تراجع"
        destructive
        onConfirm={confirmBlock}
        onCancel={() => setBlockOpen(false)}
      />

      {editOpen ? (
        <EditPostModal
          open
          onClose={() => setEditOpen(false)}
          postId={postId}
          initialBody={body}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {shareOpen ? (
        <ShareCardModal open onClose={() => setShareOpen(false)} post={post} />
      ) : null}
    </div>
  )
}
