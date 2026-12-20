'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Eye, Flag, Loader2, Send, Trash2, X } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { useToast } from '@/components/ui/Toast'
import { ReportModal } from '@/components/post/ReportModal'
import type { StoryGroup } from '@/lib/data/stories'
import {
  deleteStoryAction,
  fetchStoryViewersAction,
  recordStoryViewAction,
  replyToStoryAction,
  type StoryViewer,
} from '@/lib/actions/stories'
import { publicMediaUrl } from '@/lib/storage'
import { cn, formatRelativeTime } from '@/lib/utils'

const STORY_DURATION = 5000

const QUICK_REPLIES = ['أحسنت', 'جميل', 'شكراً']

interface StoryViewerModalProps {
  open: boolean
  groups: StoryGroup[]
  initialGroupIndex: number
  viewerId: string | null
  onClose: () => void
  onSeen: (storyId: string, groupUserId: string) => void
  onDeleted: (storyId: string, groupUserId: string) => void
}

export function StoryViewerModal({
  open,
  groups,
  initialGroupIndex,
  viewerId,
  onClose,
  onSeen,
  onDeleted,
}: StoryViewerModalProps) {
  const toast = useToast()
  const [groupIndex, setGroupIndex] = useState(initialGroupIndex)
  const [storyIndex, setStoryIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [viewersOpen, setViewersOpen] = useState(false)
  const [viewers, setViewers] = useState<StoryViewer[]>([])
  const [loadingViewers, setLoadingViewers] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reply, setReply] = useState('')
  const [replying, setReplying] = useState(false)
  const [loadedStoryId, setLoadedStoryId] = useState<string | null>(null)
  const [reportOpen, setReportOpen] = useState(false)

  const progressRef = useRef(0)
  const advanceRef = useRef<() => void>(() => {})

  const group = groups[groupIndex] ?? null
  const story = group?.stories[storyIndex] ?? null
  const mediaReady = Boolean(story && loadedStoryId === story.id)
  const isOwner = Boolean(viewerId && group && group.user.id === viewerId)
  const authorHref = group ? `/profile/${group.user.username}` : '/'

  const resetViewers = useCallback(() => {
    setViewersOpen(false)
    setViewers([])
  }, [])

  const advance = useCallback(() => {
    progressRef.current = 0
    setProgress(0)

    if (!group) {
      onClose()
      return
    }

    if (storyIndex < group.stories.length - 1) {
      setStoryIndex(storyIndex + 1)
      return
    }

    if (groupIndex < groups.length - 1) {
      setGroupIndex(groupIndex + 1)
      setStoryIndex(0)
      resetViewers()
      return
    }

    onClose()
  }, [group, groupIndex, groups.length, onClose, resetViewers, storyIndex])

  advanceRef.current = advance

  const previous = useCallback(() => {
    progressRef.current = 0
    setProgress(0)

    if (storyIndex > 0) {
      setStoryIndex(storyIndex - 1)
      return
    }

    if (groupIndex > 0) {
      const previousGroup = groups[groupIndex - 1]
      setGroupIndex(groupIndex - 1)
      setStoryIndex(Math.max(0, previousGroup.stories.length - 1))
      resetViewers()
    }
  }, [groupIndex, groups, resetViewers, storyIndex])

  // إعادة الضبط عند فتح العارض
  useEffect(() => {
    if (!open) return
    setGroupIndex(initialGroupIndex)
    setStoryIndex(0)
    setProgress(0)
    progressRef.current = 0
    setPaused(false)
    setReportOpen(false)
    resetViewers()
    setReply('')
  }, [open, initialGroupIndex, resetViewers])

  // تسجيل المشاهدة وإبلاغ الشريط (المعرّفات فقط في التبعيات لمنع أي حلقة تحديث)
  const storyId = story?.id ?? null
  const storyOwnerId = group?.user.id ?? null

  useEffect(() => {
    if (!open || !storyId || !storyOwnerId) return
    onSeen(storyId, storyOwnerId)
    if (viewerId && !isOwner) void recordStoryViewAction(storyId)
  }, [open, storyId, storyOwnerId, viewerId, isOwner, onSeen])

  // مؤقّت التقدّم — يتوقف عند الضغط المطوّل ويستأنف من الموضع نفسه
  useEffect(() => {
    if (!open || !story || paused || viewersOpen || reportOpen || !mediaReady) return

    let frame = 0
    const startProgress = progressRef.current
    const startedAt = performance.now()

    const tick = (now: number) => {
      const next = Math.min(1, startProgress + (now - startedAt) / STORY_DURATION)
      progressRef.current = next
      setProgress(next)
      if (next >= 1) {
        advanceRef.current()
        return
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [open, story, paused, viewersOpen, reportOpen, mediaReady, groupIndex, storyIndex])

  // لوحة المفاتيح: الأسهم في RTL + Escape
  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      } else if (event.key === 'ArrowLeft') {
        advanceRef.current()
      } else if (event.key === 'ArrowRight') {
        previous()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose, previous])

  // إن اختفت القصة (حُذفت) نغلق العارض بأمان بعد الرسم
  useEffect(() => {
    if (open && (!group || !story)) onClose()
  }, [open, group, story, onClose])

  if (!open || !group || !story) return null

  const openViewers = async () => {
    setViewersOpen(true)
    setPaused(true)
    if (viewers.length > 0) return

    setLoadingViewers(true)
    const result = await fetchStoryViewersAction(story.id)
    setLoadingViewers(false)

    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    setViewers(result.data)
  }

  const closeViewers = () => {
    setViewersOpen(false)
    setPaused(false)
  }

  const removeStory = async () => {
    if (deleting) return
    setDeleting(true)
    try {
      const result = await deleteStoryAction(story.id)
      if (!result.ok) {
        toast(result.error, 'error')
        return
      }
      toast('حُذفت القصة.', 'success')
      setConfirmDelete(false)
      onDeleted(story.id, group.user.id)
      advanceRef.current()
    } finally {
      setDeleting(false)
    }
  }

  const sendReply = async (text: string) => {
    const body = text.trim()
    if (!body || replying) return

    setReplying(true)
    const result = await replyToStoryAction(story.id, body)
    setReplying(false)

    if (!result.ok) {
      toast(result.error, 'error')
      return
    }

    setReply('')
    toast(`أُرسل ردك إلى ${group.user.full_name} كرسالة خاصة.`, 'success')
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-[var(--bg-scrim)] p-0 backdrop-blur-sm animate-fade-in sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`قصة ${group.user.full_name}`}
    >
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden bg-black sm:h-[92vh] sm:rounded-xl">
        {/* شريط التقدّم: يمتلئ من اليمين إلى اليسار في RTL عبر transform */}
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-2 pt-2">
          {group.stories.map((entry, index) => {
            const fill = index < storyIndex ? 1 : index === storyIndex ? progress : 0
            return (
              <span key={entry.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-[rgba(245,240,235,0.25)]">
                <span
                  className="block h-full origin-right rounded-full bg-[#F5F0EB] will-change-transform"
                  style={{ transform: `scaleX(${fill})` }}
                />
              </span>
            )
          })}
        </div>

        {/* رأس العارض */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/65 to-transparent px-3 pb-2 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href={authorHref} onClick={onClose}>
              <Avatar
                src={publicMediaUrl(group.user.avatar_path, 'avatars')}
                name={group.user.full_name}
                size={34}
              />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Link
                  href={authorHref}
                  onClick={onClose}
                  className="truncate text-[13px] font-semibold text-white hover:text-white/80"
                >
                  {group.user.full_name}
                </Link>
                {group.user.is_verified ? <VerifiedBadge size="sm" /> : null}
              </div>
              <span className="block text-[11px] text-white/70">
                {formatRelativeTime(story.createdAt)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {!isOwner ? (
              <button
                type="button"
                onClick={() => {
                  setPaused(true)
                  setReportOpen(true)
                }}
                aria-label="الإبلاغ عن القصة"
                className="flex h-11 w-11 items-center justify-center rounded-full text-white/85 transition hover:bg-white/10 hover:text-white"
              >
                <Flag className="h-4 w-4" strokeWidth={1.75} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق القصص"
              className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* الصورة */}
        <div className="relative flex-1 select-none overflow-hidden">
          {!mediaReady ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center " aria-hidden="true">
              <Loader2 className="h-6 w-6 animate-spin text-white/70" strokeWidth={2} />
            </div>
          ) : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={story.id}
            src={story.mediaUrl ?? ''}
            alt={group.user.full_name}
            className="h-full w-full object-contain"
            draggable={false}
            onLoad={() => setLoadedStoryId(story.id)}
            onError={() => setLoadedStoryId(story.id)}
          />

          {story.caption ? (
            <p className="absolute inset-x-4 bottom-24 rounded-editorial bg-black/55 px-3 py-2 text-center text-[13px] leading-relaxed text-white backdrop-blur-sm">
              {story.caption}
            </p>
          ) : null}

          {/* مناطق النقر — RTL: اليسار للتالية، اليمين للسابقة */}
          <button
            type="button"
            onClick={advance}
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onPointerCancel={() => setPaused(false)}
            onPointerLeave={() => setPaused(false)}
            aria-label="القصة التالية"
            className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-pointer touch-none"
          />
          <button
            type="button"
            onClick={previous}
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onPointerCancel={() => setPaused(false)}
            onPointerLeave={() => setPaused(false)}
            aria-label="القصة السابقة"
            className="absolute inset-y-0 right-0 z-10 w-1/3 cursor-pointer touch-none"
          />

          <span className="pointer-events-none absolute inset-y-0 left-1/2 hidden -translate-x-1/2 items-center md:flex">
            <ChevronLeft className="h-7 w-7 text-white/55" strokeWidth={1.75} />
          </span>
          <span className="pointer-events-none absolute inset-y-0 right-1/2 hidden translate-x-1/2 items-center md:flex">
            <ChevronRight className="h-7 w-7 text-white/55" strokeWidth={1.75} />
          </span>
        </div>

        {/* أسفل العارض */}
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-8">
          {isOwner ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void openViewers()}
                className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-[12px] text-white transition hover:bg-white/20"
              >
                <Eye className="h-4 w-4" strokeWidth={1.75} />
                المشاهدون
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(true)
                  setConfirmDelete(true)
                }}
                className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-[12px] text-white transition hover:bg-crimson/30"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                حذف القصة
              </button>
            </div>
          ) : viewerId ? (
            <div className="space-y-2">
              <div className="flex gap-1.5">
                {QUICK_REPLIES.map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => void sendReply(quick)}
                    className="rounded-full bg-white/10 px-3 py-1 text-[12px] text-white transition hover:bg-white/20"
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void sendReply(reply)
                    }
                  }}
                  maxLength={2000}
                  dir="auto"
                  placeholder="أرسل رداً سريعاً…"
                  aria-label="رد سريع على القصة"
                  className="h-10 flex-1 rounded-full border border-white/20 bg-white/10 px-4 text-[13px] text-white placeholder:text-white/55 focus:border-white/40 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void sendReply(reply)}
                  disabled={!reply.trim() || replying}
                  aria-label="إرسال الرد"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-[rgb(var(--text-on-accent))] shadow-[inset_0_1px_0_var(--bevel-top)] disabled:opacity-50"
                >
                  {replying ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                  ) : (
                    <Send className="h-4 w-4 flip-rtl" strokeWidth={1.9} />
                  )}
                </button>
              </div>
            </div>
          ) : (
            <p className="pb-1 text-center text-[12px] text-white/70">
              سجّل الدخول للرد على القصة.
            </p>
          )}
        </div>

        {/* لوحة المشاهدين */}
        {viewersOpen ? (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[55%] overflow-y-auto rounded-t-2xl border-t border-white/15 bg-[rgba(22,19,20,0.97)] px-4 pb-4 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-white">المشاهدون</h3>
              <button
                type="button"
                onClick={closeViewers}
                aria-label="إغلاق المشاهدين"
                className="flex h-11 w-11 items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            {loadingViewers ? (
              <p className="py-4 text-center text-[12px] text-white/70">جارٍ التحميل…</p>
            ) : viewers.length === 0 ? (
              <p className="py-4 text-center text-[12px] text-white/70">لا مشاهدين بعد.</p>
            ) : (
              <ul className="divide-y divide-white/10">
                {viewers.map((viewer) => (
                  <li key={viewer.id} className="flex items-center gap-2.5 py-2">
                    <Avatar
                      src={publicMediaUrl(viewer.avatar_path, 'avatars')}
                      name={viewer.full_name}
                      size={32}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/profile/${viewer.username}`}
                          onClick={onClose}
                          className="truncate text-[12px] text-white hover:underline"
                        >
                          {viewer.full_name}
                        </Link>
                        {viewer.is_verified ? <VerifiedBadge size="sm" /> : null}
                      </div>
                      <span className="text-[11px] text-white/55">
                        {formatRelativeTime(viewer.viewed_at)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      <ReportModal
        open={reportOpen}
        onClose={() => {
          setReportOpen(false)
          setPaused(false)
        }}
        storyId={story.id}
        targetName={group.user.full_name}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="حذف هذه القصة"
        description="ستُحذف القصة وصورتها من التخزين نهائياً."
        confirmLabel={deleting ? 'جارٍ الحذف…' : 'حذف القصة'}
        cancelLabel="تراجع"
        destructive
        onConfirm={() => void removeStory()}
        onCancel={() => {
          setConfirmDelete(false)
          setPaused(false)
        }}
      />
    </div>
  )
}
