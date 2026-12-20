'use client'

import { useState } from 'react'

import { Modal } from '@/components/ui/Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void | Promise<void>
  onCancel: () => void
  pending?: boolean
}

/** حوار تأكيد نظيف لإجراءات حسّاسة */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  destructive = false,
  onConfirm,
  onCancel,
  pending = false,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)

  const handleConfirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      size="sm"
      dismissable={!busy && !pending}
      hideClose={busy || pending}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className="btn-ghost"
            disabled={busy || pending}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={destructive ? 'btn-danger' : 'btn-primary'}
            disabled={busy || pending}
          >
            {busy ? 'جارٍ التنفيذ…' : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-soft">
        {description ?? 'هل أنت متأكد من المتابعة؟'}
      </p>
    </Modal>
  )
}
