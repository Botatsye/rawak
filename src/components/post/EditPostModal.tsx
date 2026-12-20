'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { editPostAction } from '@/lib/actions/posts'
import { cn } from '@/lib/utils'

interface EditPostModalProps {
  open: boolean
  onClose: () => void
  postId: string
  initialBody: string
  onSaved?: (body: string, editedAt: string) => void
}

const MAX_LENGTH = 500

/** نافذة تعديل التدوينة خلال 15 دقيقة من نشرها */
export function EditPostModal({ open, onClose, postId, initialBody, onSaved }: EditPostModalProps) {
  const toast = useToast()
  const [body, setBody] = useState(initialBody)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setBody(initialBody)
      setError(null)
    }
  }, [open, initialBody])

  const over = body.length > MAX_LENGTH
  const canSave = body.trim().length > 0 && !over && !pending

  const save = async () => {
    if (!canSave) return
    setPending(true)
    setError(null)
    try {
      const result = await editPostAction(postId, body.trim())
      if (!result.ok) {
        setError(result.error)
        toast(result.error, 'error')
        return
      }
      onSaved?.(result.data.body, result.data.editedAt)
      toast(result.message ?? 'تم حفظ التعديل.', 'success')
      onClose()
    } catch {
      setError('تعذّر حفظ التعديل؛ تحقّق من اتصالك ثم أعد المحاولة.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="تعديل التدوينة" size="lg">
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={5}
        maxLength={MAX_LENGTH + 200}
        autoFocus
        aria-label="نص التدوينة المعدّلة"
        className="w-full resize-none rounded-editorial border border-line bg-surface px-3.5 py-3 text-[15px] leading-[1.95] text-ink outline-none transition focus:border-line-strong placeholder:text-ink-faint"
      />
      {error ? (
        <p role="alert" className="mt-2 rounded-editorial border border-crimson/35 bg-crimson/10 px-3 py-2 text-[13px] leading-relaxed text-ink">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex items-center justify-between gap-3">
        <span
          dir="ltr"
          className={cn('text-[12px] tabular-nums', over ? 'text-crimson' : 'text-ink-faint')}
        >
          {body.length} / {MAX_LENGTH}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">إلغاء</button>
          <button type="button" onClick={() => void save()} disabled={!canSave} className="btn-primary min-w-[92px]">
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                <span>جارٍ الحفظ…</span>
              </>
            ) : (
              <span>حفظ التعديل</span>
            )}
          </button>
        </div>
      </div>
    </Modal>
  )
}
