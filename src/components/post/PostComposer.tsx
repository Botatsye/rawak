'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  Check,
  ImagePlus,
  ListOrdered,
  MessageCircle,
  MessageCircleOff,
  Loader2,
  Plus,
  Send,
  X,
} from 'lucide-react'

import { QuotedPostCard } from '@/components/post/QuotedPostCard'
import { FeatureHint } from '@/components/ui/FeatureHints'
import { MentionHashtagMenu } from '@/components/post/MentionHashtagMenu'
import { useToast } from '@/components/ui/Toast'
import { createPostAction, createThreadAction } from '@/lib/actions/posts'
import { MAX_THREAD_PARTS, POLL_DURATIONS, type PollDuration } from '@/lib/post-schema'
import { uploadMediaAction } from '@/lib/actions/upload'
import type { QuotedPostView } from '@/lib/database.types'
import { MEDIA_LIMITS, validateMediaFile } from '@/lib/moderation'
import { cn } from '@/lib/utils'

interface PendingImage {
  id: string
  file: File
  preview: string
  status: 'pending' | 'uploading' | 'done' | 'error'
  path?: string
}

export interface PostComposerProps {
  parentId?: string | null
  repostOfId?: string | null
  /** تدوينة تُقتبَس داخل هذه التدوينة */
  quotedPost?: QuotedPostView | null
  placeholder?: string
  submitLabel?: string
  /** اسم المستخدم المُردَّ عليه */
  replyToUsername?: string
  autoFocus?: boolean
  compact?: boolean
  onSuccess?: (postId: string) => void
  onCancel?: () => void
}

const MAX_LENGTH = 500
const WARN_FROM = 420
const DANGER_FROM = 486
const MAX_POLL_OPTIONS = 4
const MAX_POLL_OPTION_LENGTH = 60

const RING_RADIUS = 14
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const DURATION_LABELS: Record<PollDuration, string> = {
  24: 'يوم',
  72: '3 أيام',
  168: '7 أيام',
}

/** حلقة عدّاد دائرية: شامبانيا ← كهرمان ← قرمزي */
function CounterRing({ length, shake }: { length: number; shake: number }) {
  const ratio = Math.min(length / MAX_LENGTH, 1)
  const tone =
    length >= DANGER_FROM
      ? 'rgb(var(--semantic-danger))'
      : length >= WARN_FROM
        ? 'rgb(var(--semantic-warning))'
        : 'rgb(var(--accent-secondary))'

  return (
    <span
      key={`ring-${shake}`}
      className={cn(
        'relative flex h-[38px] w-[38px] items-center justify-center',
        shake > 0 && length > MAX_LENGTH && 'animate-shake motion-reduce:animate-none',
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="18" cy="18" r={RING_RADIUS} fill="none" stroke="var(--border-default)" strokeWidth="2.4" />
        <circle
          cx="18"
          cy="18"
          r={RING_RADIUS}
          fill="none"
          stroke={tone}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={RING_CIRCUMFERENCE * (1 - ratio)}
          className="transition-[stroke-dashoffset,stroke] duration-320 ease-out"
        />
      </svg>
      <span
        className={cn(
          'font-mono text-[10px] font-semibold tabular-nums transition-colors duration-180',
          length > MAX_LENGTH
            ? 'text-crimson'
            : length >= WARN_FROM
              ? 'text-warning'
              : 'text-ink-faint',
        )}
      >
        {MAX_LENGTH - length}
      </span>
    </span>
  )
}

/** محرّر التدوينات: نص عربي، صور متعددة، سلسلة، استطلاع، وإكمال تلقائي */
export function PostComposer({
  parentId = null,
  repostOfId = null,
  quotedPost = null,
  placeholder = 'اكتب فكرة، أو ابدأ نقاشاً.',
  submitLabel = 'نشر',
  replyToUsername,
  autoFocus = false,
  compact = false,
  onSuccess,
  onCancel,
}: PostComposerProps) {
  const toast = useToast()
  const [body, setBody] = useState('')
  const [parts, setParts] = useState<string[]>([])
  const [images, setImages] = useState<PendingImage[]>([])
  const [pollOpen, setPollOpen] = useState(false)
  const [pollOptions, setPollOptions] = useState<string[]>(['', ''])
  const [pollDuration, setPollDuration] = useState<PollDuration>(24)
  const [pending, setPending] = useState(false)
  const [published, setPublished] = useState(false)
  const [commentsDisabled, setCommentsDisabled] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [shake, setShake] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewsRef = useRef<string[]>([])
  const publishTimerRef = useRef<number | null>(null)

  const threaded = parts.length > 0
  const pollAllowed = !quotedPost && !threaded && images.length === 0
  const threadAllowed = !quotedPost

  // تنظيف المعاينات عند التفكيك
  useEffect(() => {
    const previews = previewsRef.current
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url))
      if (publishTimerRef.current) window.clearTimeout(publishTimerRef.current)
    }
  }, [])

  // النمو التلقائي
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 420)}px`
  }, [body])

  // إغلاق الاستطلاع إذا منعته الصورة أو الاقتباس أو السلسلة
  useEffect(() => {
    if (!pollAllowed) setPollOpen(false)
  }, [pollAllowed])

  const length = body.length

  useEffect(() => {
    if (length > MAX_LENGTH) setShake((value) => value + 1)
  }, [length])

  const counterClass = useMemo(() => {
    if (length >= DANGER_FROM) return 'text-crimson'
    if (length >= WARN_FROM) return 'text-warning'
    return 'text-ink-faint'
  }, [length])

  const pollError = useMemo(() => {
    if (!pollOpen) return null
    const filled = pollOptions.map((option) => option.trim()).filter(Boolean)
    if (filled.length < 2) return 'الاستطلاع يحتاج خيارين على الأقل.'
    if (filled.length !== pollOptions.length) return 'لا يمكن ترك خيار فارغ.'
    if (filled.some((option) => option.length > MAX_POLL_OPTION_LENGTH)) {
      return `كل خيار ${MAX_POLL_OPTION_LENGTH} حرفاً كحد أقصى.`
    }
    if (new Set(filled).size !== filled.length) return 'الخيارات يجب أن تكون مختلفة.'
    return null
  }, [pollOpen, pollOptions])

  const canSubmit = useMemo(() => {
    if (pending) return false
    if (threaded) {
      const all = [body, ...parts]
      return all.every((part) => part.trim().length > 0 && part.length <= MAX_LENGTH)
    }
    if (length === 0 && images.length === 0) return false
    if (length > MAX_LENGTH) return false
    if (pollOpen && pollError) return false
    return true
  }, [body, images.length, length, parts, pending, pollError, pollOpen, threaded])

  const addImages = useCallback(
    async (files: FileList | null) => {
      if (!files) return
      const list = Array.from(files)
      const remaining = MEDIA_LIMITS.maxImagesPerPost - images.length

      if (list.length > remaining) {
        toast(`يمكن إرفاق ${MEDIA_LIMITS.maxImagesPerPost} صور كحد أقصى في التدوينة الواحدة.`, 'error')
      }

      const accepted: PendingImage[] = []
      for (const file of list.slice(0, Math.max(0, remaining))) {
        const validation = validateMediaFile(file)
        if (!validation.ok) {
          toast(validation.message ?? 'الملف غير صالح.', 'error')
          continue
        }
        const preview = URL.createObjectURL(file)
        previewsRef.current.push(preview)
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          preview,
          status: 'pending',
        })
      }

      if (accepted.length > 0) {
        setImages((previous) => [...previous, ...accepted])
      }
    },
    [images.length, toast],
  )

  const removeImage = (id: string) => {
    setImages((previous) => {
      const target = previous.find((image) => image.id === id)
      if (target) URL.revokeObjectURL(target.preview)
      return previous.filter((image) => image.id !== id)
    })
  }

  const addPart = () => {
    if (parts.length >= MAX_THREAD_PARTS - 1) {
      toast(`السلسلة تقبل ${MAX_THREAD_PARTS} أجزاء كحد أقصى.`, 'error')
      return
    }
    setParts((previous) => [...previous, ''])
  }

  const removePart = (index: number) => {
    setParts((previous) => previous.filter((_, position) => position !== index))
  }

  const resetExtras = () => {
    setPollOpen(false)
    setPollOptions(['', ''])
    setPollDuration(24)
    setParts([])
  }

  const submit = useCallback(async () => {
    if (!canSubmit) return
    setPending(true)
    setError(null)

    try {
      const paths: string[] = []

      for (const image of images) {
        if (image.path) {
          paths.push(image.path)
          continue
        }

        setImages((previous) =>
          previous.map((item) => (item.id === image.id ? { ...item, status: 'uploading' } : item)),
        )

        const formData = new FormData()
        formData.append('file', image.file)

        const uploadResult = await uploadMediaAction(formData, 'post-media')

        if (!uploadResult.ok) {
          setImages((previous) =>
            previous.map((item) => (item.id === image.id ? { ...item, status: 'error' } : item)),
          )
          setError(uploadResult.error)
          toast(uploadResult.error, 'error')
          setPending(false)
          return
        }

        setImages((previous) =>
          previous.map((item) =>
            item.id === image.id ? { ...item, status: 'done', path: uploadResult.data.path } : item,
          ),
        )
        paths.push(uploadResult.data.path)
      }

      const result = threaded
        ? await createThreadAction({ parts: [body, ...parts], mediaPaths: paths })
        : await createPostAction({
            body,
            mediaPaths: paths,
            parentId,
            repostOfId,
            quotedPostId: quotedPost?.id ?? null,
            poll: pollOpen
              ? {
                  options: pollOptions.map((option) => option.trim()),
                  durationHours: pollDuration,
                }
              : null,
            commentsDisabled,
          })

      if (!result.ok) {
        setError(result.error)
        toast(result.error, 'error')
        setPending(false)
        return
      }

      setPublished(true)
      setBody('')
      setImages([])
      setCommentsDisabled(false)
      resetExtras()
      toast(result.message ?? 'تم النشر.', 'success')
      onSuccess?.(result.data.postId)

      publishTimerRef.current = window.setTimeout(() => setPublished(false), 1400)
    } catch {
      setError('تعذّر إتمام العملية؛ تحقّق من اتصالك ثم أعد المحاولة.')
      toast('تعذّر إتمام العملية؛ تحقّق من اتصالك ثم أعد المحاولة.', 'error')
    } finally {
      setPending(false)
    }
  }, [
    body,
    canSubmit,
    images,
    onSuccess,
    parentId,
    parts,
    pollDuration,
    pollOpen,
    pollOptions,
    quotedPost,
    repostOfId,
    threaded,
    toast,
  ])

  return (
    <div className={cn('flex flex-col', compact && 'gap-1')}>
      {replyToUsername ? (
        <p className="mb-2 text-[13px] text-ink-muted">
          رداً على{' '}
          <span className="font-medium text-accent-text">
            <bdi dir="ltr">@{replyToUsername}</bdi>
          </span>
        </p>
      ) : null}

      <div
        className={cn(
          'relative rounded-editorial border p-2.5 transition-[border-color,background-color,box-shadow] duration-320 ease-quiet',
          focused
            ? 'border-line-strong bg-surface-raised/70 shadow-[0_0_0_1px_rgba(158,51,64,0.25),0_14px_34px_-30px_rgba(0,0,0,0.8)]'
            : 'border-transparent bg-transparent hover:border-line',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-x-6 -top-px h-px bg-gradient-to-l from-transparent via-accent/60 to-transparent transition-opacity duration-320',
            focused ? 'opacity-100' : 'opacity-0',
          )}
        />

        {quotedPost ? (
          <div className="px-1">
            <QuotedPostCard quoted={quotedPost} preview />
          </div>
        ) : null}

        <textarea
          ref={textareaRef}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              event.preventDefault()
              void submit()
            }
          }}
          placeholder={
            threaded ? 'الجزء الأول من السلسلة…' : quotedPost ? 'تعليقك على الاقتباس…' : placeholder
          }
          rows={compact ? 2 : 3}
          autoFocus={autoFocus}
          maxLength={MAX_LENGTH + 200}
          aria-label={threaded ? 'الجزء الأول من السلسلة' : 'نص التدوينة'}
          className={cn(
            'mt-1.5 w-full resize-none bg-transparent px-1 text-[15px] leading-[1.95] text-ink outline-none placeholder:text-ink-faint',
            compact ? 'min-h-[52px]' : 'min-h-[84px]',
          )}
        />

        <MentionHashtagMenu
          value={body}
          onChange={setBody}
          textareaRef={textareaRef}
          disabled={pending}
        />

        {images.length > 0 ? (
          <ul className="mt-2 grid grid-cols-2 gap-2 px-1 sm:grid-cols-4">
            {images.map((image) => (
              <li
                key={image.id}
                className="group relative aspect-square overflow-hidden rounded-editorial border border-line bg-surface animate-scale-in"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.preview}
                  alt="معاينة الصورة المرفقة"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  aria-label="إزالة الصورة"
                  className="absolute end-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-canvas/85 text-ink-soft transition duration-180 hover:bg-crimson/20 hover:text-crimson"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
                {image.status === 'uploading' ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-canvas/70">
                    <Loader2 className="h-5 w-5 animate-spin text-accent-text" strokeWidth={1.75} />
                  </span>
                ) : null}
                {image.status === 'error' ? (
                  <span className="absolute inset-x-0 bottom-0 bg-crimson/85 py-1 text-center text-[11px] text-ink">
                    فشل الرفع
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {/* أجزاء السلسلة: كل جزء صندوق مستقل بعدّاد صغير */}
        {threaded ? (
          <ol className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
            {parts.map((part, index) => (
              <li key={`part-${index}`} className="relative ps-1">
                <span className="mb-1 flex items-center justify-between text-[11px] text-ink-faint">
                  <span>الجزء {index + 2}</span>
                  <span className="flex items-center gap-2">
                    <span className={cn('tabular-nums', part.length > MAX_LENGTH && 'text-crimson')}>
                      {MAX_LENGTH - part.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePart(index)}
                      aria-label={`حذف الجزء ${index + 2}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-editorial text-ink-faint transition hover:bg-surface hover:text-crimson"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </span>
                </span>
                <textarea
                  value={part}
                  onChange={(event) =>
                    setParts((previous) =>
                      previous.map((item, position) =>
                        position === index ? event.target.value : item,
                      ),
                    )
                  }
                  rows={2}
                  maxLength={MAX_LENGTH + 200}
                  aria-label={`نص الجزء ${index + 2}`}
                  placeholder="أكمل الفكرة…"
                  className="w-full resize-none rounded-editorial border border-line bg-surface px-3 py-2 text-[14.5px] leading-[1.9] text-ink outline-none transition focus:border-line-strong placeholder:text-ink-faint"
                />
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={addPart}
                disabled={parts.length >= MAX_THREAD_PARTS - 1}
                className="btn-subtle min-h-8 px-2 py-1 text-[12px]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                إضافة جزء
              </button>
            </li>
          </ol>
        ) : null}

        {/* محرّر الاستطلاع */}
        {pollOpen ? (
          <div className="mt-3 border-t border-line pt-3">
            <p className="mb-2 text-[12px] text-ink-muted">خيارات الاستطلاع</p>
            <ul className="flex flex-col gap-2">
              {pollOptions.map((option, index) => (
                <li key={`poll-${index}`} className="flex items-center gap-2">
                  <input
                    value={option}
                    onChange={(event) =>
                      setPollOptions((previous) =>
                        previous.map((item, position) =>
                          position === index ? event.target.value : item,
                        ),
                      )
                    }
                    maxLength={MAX_POLL_OPTION_LENGTH}
                    aria-label={`الخيار ${index + 1}`}
                    placeholder={`الخيار ${index + 1}`}
                    className="field min-h-9 py-1.5 text-[13.5px]"
                  />
                  {pollOptions.length > 2 ? (
                    <button
                      type="button"
                      onClick={() => setPollOptions((previous) => previous.filter((_, p) => p !== index))}
                      aria-label={`حذف الخيار ${index + 1}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-editorial text-ink-faint transition hover:bg-surface hover:text-crimson"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setPollOptions((previous) =>
                    previous.length >= MAX_POLL_OPTIONS ? previous : [...previous, ''],
                  )
                }
                disabled={pollOptions.length >= MAX_POLL_OPTIONS}
                className="btn-subtle min-h-8 px-2 py-1 text-[12px]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                خيار آخر
              </button>

              <div role="group" aria-label="مدة التصويت" className="flex items-center gap-1">
                {POLL_DURATIONS.map((duration) => (
                  <button
                    key={duration}
                    type="button"
                    onClick={() => setPollDuration(duration)}
                    aria-pressed={pollDuration === duration}
                    className={cn(
                      'rounded-editorial border px-2.5 py-1 text-[12px] transition',
                      pollDuration === duration
                        ? 'border-accent bg-accent/10 text-ink'
                        : 'border-line text-ink-muted hover:text-ink',
                    )}
                  >
                    {DURATION_LABELS[duration]}
                  </button>
                ))}
              </div>
            </div>

            {pollError ? <p className="mt-2 text-[12px] text-ink-muted">{pollError}</p> : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-2 rounded-editorial border border-crimson/35 bg-crimson/10 px-3 py-2 text-[13px] leading-relaxed text-ink"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-3 border-t border-line pt-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={images.length >= MEDIA_LIMITS.maxImagesPerPost || pending || threaded}
            className="btn-subtle sheen min-h-9 px-2 py-1.5"
            aria-label="إرفاق صورة"
          >
            <ImagePlus className="h-4 w-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">صورة</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(event) => {
              void addImages(event.target.files)
              event.target.value = ''
            }}
          />

          <button
            type="button"
            onClick={() => (threaded ? setParts([]) : addPart())}
            disabled={pending || !threadAllowed}
            aria-pressed={threaded}
            className={cn('btn-subtle min-h-9 px-2 py-1.5', threaded && 'text-accent-text')}
            aria-label={threaded ? 'إلغاء السلسلة' : 'تحويل إلى سلسلة'}
          >
            <ListOrdered className="h-4 w-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">سلسلة</span>
          </button>

          <button
            type="button"
            onClick={() => setPollOpen((value) => !value)}
            disabled={pending || !pollAllowed}
            aria-pressed={pollOpen}
            className={cn('btn-subtle min-h-9 px-2 py-1.5', pollOpen && 'text-accent-text')}
            aria-label={pollOpen ? 'إلغاء الاستطلاع' : 'إضافة استطلاع'}
          >
            <BarChart3 className="h-4 w-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">استطلاع</span>
          </button>

          {!parentId && !quotedPost && !repostOfId && !threaded ? (
            <FeatureHint
              id="comments_toggle_v1"
              title="إغلاق التعليقات"
              description="أوقف الردود على هذه التدوينة قبل نشرها. يمكنك إعادة فتحها لاحقاً من قائمة الخيارات."
            >
              <button
                type="button"
                onClick={() => setCommentsDisabled((value) => !value)}
                disabled={pending}
                aria-pressed={commentsDisabled}
                className={cn(
                  'btn-subtle min-h-9 px-2 py-1.5',
                  commentsDisabled && 'text-accent-text',
                )}
                aria-label={commentsDisabled ? 'فتح التعليقات' : 'إغلاق التعليقات'}
              >
                {commentsDisabled ? (
                  <MessageCircleOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span className="hidden sm:inline">
                  {commentsDisabled ? 'التعليقات مغلقة' : 'إغلاق التعليقات'}
                </span>
              </button>
            </FeatureHint>
          ) : null}

          <span className="text-[12px] tabular-nums text-ink-faint">
            {images.length > 0 ? `${images.length} / ${MEDIA_LIMITS.maxImagesPerPost} صور` : ''}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span
            dir="ltr"
            className={cn('hidden font-mono text-[12px] tabular-nums sm:inline', counterClass)}
          >
            {length} / {MAX_LENGTH}
          </span>
          <span className={cn('sm:hidden', counterClass)}>
            <CounterRing length={length} shake={shake} />
          </span>
          <span aria-live="polite" className="sr-only">
            {length} من {MAX_LENGTH} حرفاً
          </span>

          {onCancel ? (
            <button type="button" onClick={onCancel} className="btn-ghost">
              إلغاء
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={!canSubmit}
            className={cn(
              'btn-primary sheen min-w-[92px] overflow-hidden',
              published && 'border-accent-hover bg-accent-hover',
            )}
            aria-live="polite"
          >
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                <span>جارٍ النشر…</span>
              </>
            ) : published ? (
              <>
                <Check className="h-4 w-4 animate-icon-pop" strokeWidth={2.4} />
                <span>تم</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4 flip-rtl" strokeWidth={1.75} />
                <span>{threaded ? 'نشر السلسلة' : submitLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
