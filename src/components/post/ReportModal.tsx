'use client'

import { useState } from 'react'
import { Flag } from 'lucide-react'

import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { reportPostAction, reportUserAction } from '@/lib/actions/moderation'
import { reportStoryAction } from '@/lib/actions/relations'
import { REPORT_CATEGORIES, type ReportCategory } from '@/lib/report-categories'
import { cn } from '@/lib/utils'

interface ReportModalProps {
  open: boolean
  onClose: () => void
  /** بلاغ عن تدوينة */
  postId?: string
  /** بلاغ عن حساب */
  userId?: string
  /** بلاغ عن ستوري */
  storyId?: string
  /** اسم صاحب المحتوى المُبلَّغ عنه */
  targetName?: string
}

/** نافذة الإبلاغ الموحّدة: تدوينة أو حساب أو ستوري. */
export function ReportModal({ open, onClose, postId, userId, storyId, targetName }: ReportModalProps) {
  const toast = useToast()
  const [category, setCategory] = useState<ReportCategory | ''>('')
  const [notes, setNotes] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const targetLabel = postId ? 'محتوى مخالف' : storyId ? 'قصة مخالفة' : 'حساب مخالف'

  const submit = async () => {
    if (!category) {
      setError('يرجى اختيار فئة البلاغ.')
      return
    }

    setPending(true)
    setError(null)

    const result = postId
      ? await reportPostAction(postId, category, notes)
      : storyId
        ? await reportStoryAction(storyId, category, notes)
        : userId
          ? await reportUserAction(userId, category, notes)
          : { ok: false as const, error: 'تعذّر تحديد هدف البلاغ.' }

    setPending(false)

    if (!result.ok) {
      setError(result.error)
      toast(result.error, 'error')
      return
    }

    toast(result.message ?? 'تم استلام بلاغك.', 'success')
    setCategory('')
    setNotes('')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`إبلاغ عن ${targetLabel}`}
      description={
        targetName
          ? `سيصل البلاغ إلى فريق الإشراف في رَواق ويظهر اسم «${targetName}» في تفاصيله.`
          : 'سيصل البلاغ إلى فريق الإشراف في رَواق.'
      }
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-ghost" disabled={pending}>
            إلغاء
          </button>
          <button type="button" onClick={() => void submit()} className="btn-primary" disabled={pending}>
            <Flag className="h-4 w-4" strokeWidth={1.75} />
            {pending ? 'جارٍ الإرسال…' : 'إرسال البلاغ'}
          </button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] text-ink-muted">اختر فئة البلاغ</legend>

        {REPORT_CATEGORIES.map((item) => (
          <label
            key={item.value}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-editorial border px-3 py-2.5 transition',
              category === item.value
                ? 'border-accent/60 bg-accent/10'
                : 'border-line hover:border-line-strong hover:bg-surface',
            )}
          >
            <input
              type="radio"
              name="report-category"
              value={item.value}
              checked={category === item.value}
              onChange={() => setCategory(item.value)}
              className="mt-1 h-3.5 w-3.5 accent-[rgb(var(--accent-primary))]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] font-medium text-ink">{item.label}</span>
              <span className="text-[12px] text-ink-muted">{item.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="mt-4">
        <label htmlFor="report-notes" className="mb-1 block text-[13px] text-ink-muted">
          ملاحظات إضافية (اختياري)
        </label>
        <textarea
          id="report-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="أضف سياقاً يساعد فريق الإشراف على الفهم…"
          className="field resize-none"
        />
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-[13px] text-crimson">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}
